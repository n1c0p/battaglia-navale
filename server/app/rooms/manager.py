# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Registro in memoria delle stanze: creazione, ricerca, pulizia.

Il server gira con un solo worker uvicorn, quindi un unico `RoomManager` con un
dizionario `codice -> Room` è sufficiente: tutte le connessioni vedono le stesse stanze.
"""

# Annotazioni di tipo valutate in modo pigro (permette `int | None` ecc.).
from __future__ import annotations

# dataclasses.replace crea una copia di una dataclass cambiando solo alcuni campi:
# serve a personalizzare le regole di una stanza senza toccare quelle globali.
import dataclasses

# logging per scrivere nei log del server la creazione e l'eliminazione delle stanze.
import logging

# secrets per estrarre i caratteri del codice stanza in modo non prevedibile.
import secrets

# time per misurare da quanto tempo una stanza è inattiva.
import time

# Literal permette di dire che `mode` può valere solo "pvp" oppure "ai".
from typing import Literal

# config contiene i parametri del server (limiti, tempi di scadenza, regole di default).
from app import config

# GameError è l'eccezione con codice di errore che viene poi inviata al client.
from app.game import GameError

# Room è la singola stanza gestita da questo registro.
from app.rooms.room import Room

# Logger dedicato alle stanze: i messaggi compaiono con il nome "battaglianavale.rooms".
log = logging.getLogger("battaglianavale.rooms")


# Alfabeto dei codici stanza: lettere maiuscole e cifre senza i caratteri che si
# confondono a voce o a occhio (0 e O, 1 con I e L), così il codice si detta facilmente.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # senza 0/O e 1/I/L


# Lunghezza del codice: 5 caratteri su 31 simboli danno circa 28 milioni di combinazioni,
# molte più delle stanze che possono esistere contemporaneamente (MAX_ROOMS).
CODE_LEN = 5


class RoomManager:
    """Contiene tutte le stanze attive e le crea, cerca, elimina e ripulisce."""

    def __init__(self) -> None:
        """Parte con il registro vuoto."""
        # Dizionario codice stanza -> oggetto Room.
        self.rooms: dict[str, Room] = {}

    def create(
        self, mode: Literal["pvp", "ai"], level: int | None, adjacent: bool | None = None
    ) -> Room:
        """Crea una nuova stanza con un codice univoco e la registra.

        Parametri:
            mode: "pvp" per due giocatori umani, "ai" per giocare contro il server.
            level: livello di difficoltà dell'IA; ignorato (forzato a None) in modalità pvp.
            adjacent: regola scelta da chi crea la stanza: se True le navi possono
                toccarsi, se False no; None significa "usa il default del server".

        Ritorna la stanza creata. Solleva GameError("room_full") se si è raggiunto il
        numero massimo di stanze attive.
        """
        # Protezione dalle risorse: oltre MAX_ROOMS stanze in memoria si rifiuta la
        # creazione, così un client malevolo non può esaurire la RAM del server.
        if len(self.rooms) >= config.MAX_ROOMS:
            raise GameError("room_full", "troppe stanze attive, riprova più tardi")
        # Genera codici casuali finché non ne trova uno non ancora usato.
        while True:
            # Estrae CODE_LEN caratteri dall'alfabeto e li concatena in una stringa.
            code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))
            # Se il codice è libero esce dal ciclo; in caso di collisione ritenta.
            if code not in self.rooms:
                break
        # Parte dalle regole di default del server (lette da variabili d'ambiente).
        rules = config.RULES
        # Se il creatore ha scelto esplicitamente la regola sulle navi adiacenti...
        if adjacent is not None:
            # ...crea una copia delle regole con solo quel campo cambiato (Rules è una
            # dataclass immutabile: le regole globali restano intatte per le altre stanze).
            rules = dataclasses.replace(rules, allow_adjacent=adjacent)
        # Crea la stanza e la registra nel dizionario con un'unica assegnazione multipla.
        # Il livello dell'IA ha senso solo in modalità "ai": in pvp viene azzerato a None.
        room = self.rooms[code] = Room(code, mode, level if mode == "ai" else None, rules)
        # Traccia nei log la creazione con i parametri principali (utile per diagnosi).
        log.info(
            "room_created room=%s mode=%s level=%s adjacent=%s",
            code,
            mode,
            room.level,
            rules.allow_adjacent,
        )
        # Restituisce la stanza al chiamante, che vi inserirà il primo giocatore.
        return room

    def get(self, code: str) -> Room:
        """Restituisce la stanza con il codice dato o solleva GameError("room_not_found")."""
        # dict.get restituisce None invece di sollevare KeyError se il codice manca.
        room = self.rooms.get(code)
        # Codice sbagliato oppure stanza già eliminata dalla pulizia: errore per il client.
        if room is None:
            raise GameError("room_not_found", "stanza inesistente o scaduta")
        # Stanza trovata.
        return room

    def delete(self, code: str) -> None:
        """Rimuove la stanza dal registro e ne ferma i task in background.

        Se il codice non esiste non fa nulla (può essere già stata eliminata).
        """
        # pop con default None: toglie la stanza se c'è, senza errori se non c'è.
        room = self.rooms.pop(code, None)
        # Agisce solo se la stanza esisteva davvero.
        if room:
            # Annulla i timer pendenti (mossa IA, grazia, timeout) della stanza.
            room.close()
            # Registra l'eliminazione nei log.
            log.info("room_deleted room=%s", code)

    def cleanup(self, now: float | None = None) -> None:
        """Elimina le stanze abbandonate o scadute; chiamata periodicamente dal server.

        Una stanza viene eliminata se:
        - è inattiva da più di IDLE_TTL_S (30 minuti), qualunque sia la fase;
        - è ancora in attesa del secondo giocatore da più di WAITING_TTL_S (15 minuti);
        - la partita è finita e nessun giocatore è più connesso.

        Parametri:
            now: istante "attuale" secondo time.monotonic(); i test lo passano a mano
                per simulare il passare del tempo senza aspettare davvero.
        """
        # Usa l'orologio monotono (non va mai indietro, a differenza dell'ora di sistema)
        # a meno che il chiamante non abbia fornito un istante esplicito.
        now = time.monotonic() if now is None else now
        # Itera su una copia (list(...)) perché delete modifica il dizionario durante il
        # ciclo, cosa che con l'iterazione diretta solleverebbe RuntimeError.
        for code, room in list(self.rooms.items()):
            # Secondi trascorsi dall'ultima attività registrata nella stanza.
            idle = now - room.last_activity
            # La stanza va eliminata se vale almeno una delle tre condizioni:
            if (
                # 1) troppo tempo senza attività, in qualunque fase;
                idle > config.IDLE_TTL_S
                # 2) nessun avversario si è unito entro il tempo massimo di attesa;
                or (room.phase == "waiting" and idle > config.WAITING_TTL_S)
                # 3) partita conclusa e nessuno è rimasto connesso (rivincita impossibile).
                or (room.phase == "finished" and not room.connected())
            ):
                # Rimuove la stanza e ne annulla i task.
                self.delete(code)
