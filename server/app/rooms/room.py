# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Stanza: giocatori, partita, IA, turni e disconnessioni.

Ogni metodo pubblico di Room va chiamato tenendo `room.lock`: gli eventi di una
stanza sono elaborati uno alla volta (niente race tra due `shoot` simultanei).
I task in background (mossa IA, grazia, timeout di turno) prendono il lock da sé.

Convenzioni usate in tutto il file:
- i giocatori sono identificati da un indice: 0 = giocatore "A" (chi ha creato la
  stanza), 1 = giocatore "B"; l'avversario di `i` è quindi sempre `1 - i`;
- in modalità "ai" il posto 1 resta `None` e lo occupa l'IA che gira sul server;
- i messaggi verso i client sono dizionari semplici con la chiave "t" (tipo del
  messaggio) secondo il protocollo WebSocket: room_joined, opponent_joined, phase,
  placement_ok, battle_start, shot_result, turn, game_over, opponent_disconnected,
  opponent_reconnected, opponent_left, state, rematch_offered, rematch_start;
- il server non invia mai le navi dell'avversario prima della fine della partita:
  durante il gioco si rivelano solo le celle delle navi affondate.
"""

# Annotazioni di tipo valutate in modo pigro (permette `Player | None` ecc.).
from __future__ import annotations

# asyncio: lock, task in background e attese temporizzate (sleep).
import asyncio

# logging per registrare la fine delle partite.
import logging

# secrets.compare_digest confronta i token in tempo costante (contro i timing attack).
import secrets

# time.monotonic per registrare l'istante dell'ultima attività della stanza.
import time

# Coroutine serve solo per annotare il tipo dell'argomento di `_spawn`.
from collections.abc import Coroutine

# Any e Literal per le annotazioni di tipo.
from typing import Any, Literal

# Parametri del server: regole di default e tempi (GRACE_S, AI_DELAY_S, ...).
from app import config

# AI è l'interfaccia comune delle IA; make_ai costruisce quella del livello richiesto.
from app.ai import AI, make_ai

# Classi del motore di gioco, indipendenti dalla rete:
# Board (griglia con navi e colpi), Game (partita a due), GameError (errore con codice),
# Rules (regole), Ship (nave), ShotResult (esito di un colpo).
from app.game import Board, Game, GameError, Rules, Ship, ShotResult

# Conn: interfaccia della connessione di un client.
from app.rooms.conn import Conn

# Player: un giocatore umano della stanza.
from app.rooms.player import Player

# Logger condiviso con il RoomManager.
log = logging.getLogger("battaglianavale.rooms")


# Fasi in cui la partita è "in corso": piazzamento delle navi e battaglia.
# Una disconnessione in queste fasi avvia il periodo di grazia per riconnettersi.
ACTIVE = ("placement", "battle")


def _who(viewer: int, actor: int) -> Literal["you", "opp"]:
    """Traduce l'indice di un giocatore dal punto di vista di chi riceve il messaggio.

    Ogni client non conosce gli indici 0/1 nei messaggi di gioco: sa solo se un'azione
    riguarda lui ("you") o l'avversario ("opp"). `viewer` è chi riceve il messaggio,
    `actor` è il giocatore che ha compiuto l'azione (o a cui tocca il turno, o che ha vinto).
    """
    # Se chi guarda coincide con chi agisce è "you", altrimenti è l'avversario.
    return "you" if viewer == actor else "opp"


def _sunk(ship: Ship) -> dict:
    """Descrive una nave affondata per il client: dimensione e celle occupate.

    È l'unica informazione sulle navi avversarie che il server rivela durante la
    battaglia, e solo dopo che la nave è stata affondata.
    """
    # Le celle sono tuple (riga, colonna): vengono convertite in liste perché il JSON
    # non ha le tuple e il client si aspetta array [r, c].
    return {"size": ship.size, "cells": [list(cell) for cell in ship.cells]}


class Room:
    """Una stanza di gioco: due posti, una partita e la logica di turni e connessioni.

    Attributi principali:
        code: codice di 5 caratteri con cui gli altri entrano nella stanza.
        rules: regole della partita (es. allow_adjacent), fissate alla creazione.
        mode: "pvp" (due umani) oppure "ai" (umano contro l'IA del server).
        level: livello dell'IA (solo in modalità "ai").
        players: i due posti; None se libero o, in modalità "ai", occupato dall'IA.
        lock: asyncio.Lock che serializza gli eventi della stanza.
        tasks: task in background vivi, da annullare alla chiusura.
        reason: motivo della fine dell'ultima partita (all_sunk, resign, timeout).
        moves: numero di colpi sparati nella partita corrente.
        ai: istanza dell'IA (solo in modalità "ai").
        game: la partita corrente; viene sostituita da una nuova a ogni rivincita.
        last_activity: istante (time.monotonic) dell'ultima attività, per la pulizia.
    """

    def __init__(
        self,
        code: str,
        mode: Literal["pvp", "ai"],
        level: int | None = None,
        rules: Rules | None = None,
    ):
        """Crea la stanza vuota e prepara subito la prima partita.

        Parametri:
            code: codice univoco della stanza (generato dal RoomManager).
            mode: "pvp" oppure "ai".
            level: livello dell'IA; None in pvp.
            rules: regole scelte da chi crea la stanza; None = default del server.
        """
        # Memorizza il codice della stanza.
        self.code = code
        # Usa le regole passate oppure, se mancano, quelle di default del server.
        self.rules = rules or config.RULES  # regole della stanza, scelte da chi la crea
        # Modalità di gioco: "pvp" o "ai".
        self.mode = mode
        # Livello di difficoltà dell'IA (None in pvp).
        self.level = level
        # Due posti inizialmente vuoti: l'indice 0 è "A", l'indice 1 è "B".
        self.players: list[Player | None] = [None, None]  # in modalità ai il giocatore 1 è l'IA
        # Lock asincrono: garantisce che gli eventi di questa stanza siano elaborati uno
        # alla volta, per esempio che due colpi arrivati insieme non si sovrappongano.
        self.lock = asyncio.Lock()
        # Insieme dei task in background ancora in esecuzione. Tenerne un riferimento
        # serve anche a evitare che il garbage collector li distrugga prima del termine.
        self.tasks: set[asyncio.Task] = set()
        # Nessuna partita è ancora finita, quindi nessun motivo di fine.
        self.reason: str | None = None
        # Nessun colpo ancora sparato.
        self.moves = 0
        # L'IA viene creata da _new_game se la modalità è "ai".
        self.ai: AI | None = None
        # Crea la prima partita (in modalità "ai" piazza anche le navi dell'IA).
        self.game: Game = self._new_game()
        # Segna l'istante di creazione come ultima attività.
        self.touch()

    # --- utilità ---------------------------------------------------------

    def touch(self) -> None:
        """Aggiorna l'istante dell'ultima attività (usato dalla pulizia delle stanze)."""
        # time.monotonic non è influenzato dai cambi dell'orologio di sistema.
        self.last_activity = time.monotonic()

    @property
    def phase(self) -> str:
        """Fase della stanza vista dall'esterno.

        Ritorna "waiting" se in pvp manca ancora il secondo giocatore; altrimenti la
        fase della partita: "placement", "battle" oppure "finished".
        """
        # In pvp, finché il posto 1 è vuoto, si sta aspettando l'avversario. (In modalità
        # "ai" il posto 1 è sempre None, ma lì l'avversario c'è già: è l'IA.)
        if self.mode == "pvp" and self.players[1] is None:
            return "waiting"
        # Altrimenti la fase coincide con quella della partita.
        return self.game.phase

    def humans(self) -> list[tuple[int, Player]]:
        """Elenca i giocatori umani presenti come coppie (indice, Player)."""
        # Salta i posti vuoti (e quindi anche il posto dell'IA, che vale None).
        return [(i, p) for i, p in enumerate(self.players) if p is not None]

    def connected(self) -> bool:
        """True se almeno un giocatore umano ha una connessione aperta."""
        # any si ferma al primo giocatore connesso trovato.
        return any(p.conn is not None for _, p in self.humans())

    def find_token(self, token: str) -> int | None:
        """Cerca il giocatore a cui appartiene `token`; ritorna il suo indice o None.

        È così che un client riprende il proprio posto dopo una disconnessione: il token
        è l'unica credenziale e chi lo presenta viene trattato come quel giocatore.
        """
        # Controlla ogni giocatore umano della stanza.
        for i, p in self.humans():
            # compare_digest impiega lo stesso tempo qualunque sia il punto in cui le
            # stringhe differiscono: un attaccante non può indovinare il token misurando
            # i tempi di risposta carattere per carattere.
            if secrets.compare_digest(p.token, token):
                return i
        # Nessun giocatore ha questo token.
        return None

    def _spawn(self, coro: Coroutine[Any, Any, None]) -> asyncio.Task:
        """Avvia `coro` come task in background legato alla stanza e lo restituisce."""
        # Pianifica l'esecuzione della coroutine nel loop di asyncio senza aspettarla.
        task = asyncio.create_task(coro)
        # Registra il task, così close() potrà annullarlo e il GC non lo raccoglie.
        self.tasks.add(task)
        # Quando il task termina (in qualunque modo) si toglie da solo dall'insieme.
        task.add_done_callback(self.tasks.discard)
        # Il chiamante può conservarlo (es. per annullare il timer di grazia).
        return task

    def close(self) -> None:
        """Annulla tutti i task in background; chiamato quando la stanza viene eliminata."""
        # Itera su una copia: l'annullamento fa scattare discard, che modifica l'insieme.
        for task in list(self.tasks):
            # Chiede l'annullamento: il task riceverà CancelledError al prossimo await.
            task.cancel()

    async def _broadcast(self, msg: dict) -> None:
        """Invia lo stesso messaggio a tutti i giocatori umani della stanza."""
        # L'IA non riceve messaggi: humans() la esclude.
        for _, p in self.humans():
            # Player.send ignora in silenzio i giocatori disconnessi.
            await p.send(msg)

    def _new_game(self) -> Game:
        """Crea una nuova partita (all'avvio e a ogni rivincita) e la restituisce.

        Azzera il motivo di fine e il contatore dei colpi; in modalità "ai" piazza a caso
        le navi dell'IA e crea una nuova IA "a memoria vuota".
        """
        # Nuova partita con le regole della stanza; sostituisce l'eventuale precedente.
        # I task in background della partita vecchia se ne accorgeranno confrontando
        # `self.game is game` e non faranno nulla.
        self.game = Game(self.rules)
        # La nuova partita non è ancora finita.
        self.reason = None
        # Nessun colpo sparato nella nuova partita.
        self.moves = 0
        # Solo contro l'IA il server deve preparare la flotta dell'avversario.
        if self.mode == "ai":
            # Griglia temporanea con le stesse regole (es. navi adiacenti sì/no).
            board = Board(self.rules)
            # Dispone a caso tutta la flotta rispettando le regole.
            board.place_random()  # l'IA piazza a caso
            # Consegna la flotta alla partita come piazzamento del giocatore 1 (l'IA).
            self.game.place(1, board.ships)
            # Crea una nuova IA del livello scelto (1 se il livello manca).
            self.ai = make_ai(self.level or 1, self.rules)
        # Restituisce la partita (usato da __init__ per l'assegnazione a self.game).
        return self.game

    # --- ingresso e uscita -----------------------------------------------

    def room_joined(self, i: int) -> dict:
        """Costruisce il messaggio "room_joined" per il giocatore `i` appena entrato.

        Contiene il token di sessione: va inviato solo al diretto interessato, mai
        all'avversario.
        """
        # L'avversario, se c'è (None se il posto è vuoto o se è l'IA).
        other = self.players[1 - i]
        # Messaggio di benvenuto con tutto ciò che il client deve sapere sulla stanza.
        return {
            # Tipo del messaggio nel protocollo.
            "t": "room_joined",
            # Codice da condividere con l'amico (o da mostrare a schermo).
            "code": self.code,
            # Token segreto: il client lo salva per potersi riconnettere.
            "token": self.players[i].token,
            # Lettera del posto: "AB"[0] = "A", "AB"[1] = "B".
            "you": "AB"[i],
            # Modalità di gioco ("pvp" o "ai").
            "mode": self.mode,
            # Livello dell'IA (None in pvp).
            "level": self.level,
            # Regola della stanza: se le navi possono toccarsi.
            "adjacent": self.rules.allow_adjacent,
            # Nome dell'avversario se già presente, altrimenti None.
            "opponent_nick": other.nick if other else None,
        }

    async def join(self, nick: str, conn: Conn) -> int:
        """Fa entrare un secondo giocatore umano in una stanza pvp; ritorna il suo indice.

        Solleva GameError("room_full") se la stanza è contro l'IA o il posto è già preso.
        """
        # Si può entrare solo in una stanza pvp con il posto 1 ancora libero.
        if self.mode != "pvp" or self.players[1] is not None:
            raise GameError("room_full", "stanza piena")
        # Crea il giocatore (con token nuovo) e lo mette nel posto 1 ("B").
        p = self.players[1] = Player(nick)
        # Associa la connessione da cui è arrivata la richiesta.
        p.conn = conn
        # Invia al nuovo arrivato i dati della stanza e il suo token.
        await p.send(self.room_joined(1))
        # Avvisa il creatore della stanza che l'avversario è arrivato (solo il nick).
        await self.players[0].send({"t": "opponent_joined", "nick": nick})
        # Ora la stanza è completa: si passa al piazzamento delle navi per entrambi.
        await self._broadcast({"t": "phase", "phase": "placement"})
        # Indice del giocatore appena entrato.
        return 1

    async def resume(self, i: int, conn: Conn) -> None:
        """Ricollega il giocatore `i` (identificato dal token) alla nuova connessione `conn`.

        Annulla l'eventuale periodo di grazia in corso, avvisa l'avversario se il
        giocatore era davvero assente e gli invia uno snapshot completo dello stato.
        """
        # Il giocatore che sta riprendendo il posto.
        p = self.players[i]
        # Ricorda se era disconnesso: un resume può arrivare anche mentre la vecchia
        # connessione risulta ancora aperta (es. ricarica della pagina molto rapida).
        was_away = p.conn is None
        # La nuova connessione sostituisce l'eventuale precedente.
        p.conn = conn
        # Se aveva abbandonato, rientrando torna a tutti gli effetti nella stanza.
        p.left = False
        # Se era partito il timer di grazia per la sconfitta a tavolino...
        if p.grace_task:
            # ...lo annulla: il giocatore è tornato in tempo.
            p.grace_task.cancel()
            # E dimentica il riferimento al task ormai annullato.
            p.grace_task = None
        # L'avversario umano (None se assente o se si gioca contro l'IA).
        other = self.players[1 - i]
        # Avvisa l'avversario del ritorno solo se il giocatore era davvero via, se c'è un
        # avversario umano e se la partita è iniziata (in corso o appena finita).
        if was_away and other and self.phase in (*ACTIVE, "finished"):
            await other.send({"t": "opponent_reconnected"})
        # Invia al giocatore lo stato completo per ridisegnare l'interfaccia da zero.
        await p.send(self.snapshot(i))

    async def disconnect(self, i: int, conn: Conn) -> None:
        """Gestisce la chiusura della connessione `conn` del giocatore `i`.

        Durante la partita avvisa l'avversario e avvia il periodo di grazia (GRACE_S
        secondi) per riconnettersi; a partita finita annulla l'offerta di rivincita.
        """
        # Il giocatore a cui apparteneva la connessione chiusa.
        p = self.players[i]
        # Se il giocatore non c'è più, o se la connessione chiusa non è quella attuale
        # (perché un resume l'ha già sostituita con una nuova), non c'è nulla da fare.
        if p is None or p.conn is not conn:
            return  # connessione già sostituita da un resume
        # Segna il giocatore come disconnesso.
        p.conn = None
        # L'avversario umano, se presente.
        other = self.players[1 - i]
        # Disconnessione a partita in corso (e non per abbandono volontario):
        if self.phase in ACTIVE and not p.left:
            # Se c'è un avversario umano, gli dice quanti secondi aspettare al massimo.
            if other:
                await other.send({"t": "opponent_disconnected", "grace_s": config.GRACE_S})
            # Avvia il timer di grazia legato alla partita corrente: se il giocatore non
            # torna entro GRACE_S secondi perde a tavolino.
            p.grace_task = self._spawn(self._grace_expired(i, self.game))
        # Disconnessione a partita finita con un avversario ancora presente:
        elif self.phase == "finished" and other and not p.left:
            # Ritira l'eventuale richiesta di rivincita del giocatore uscito.
            p.rematch = False
            # L'avversario viene avvisato che non potrà più ottenere la rivincita.
            await other.send({"t": "opponent_left"})  # niente rivincita possibile

    async def _grace_expired(self, i: int, game: Game) -> None:
        """Task in background: allo scadere della grazia il giocatore `i` perde.

        `game` è la partita per cui il timer è stato avviato: se nel frattempo è cambiata
        (rivincita) o è già finita, il timer non fa nulla.
        """
        # Attende il periodo di grazia (se il giocatore torna, resume annulla il task qui).
        await asyncio.sleep(config.GRACE_S)
        # Il task gira fuori dal flusso normale dei messaggi: prende il lock della stanza
        # per non sovrapporsi ad altri eventi.
        async with self.lock:
            # Agisce solo se la partita è ancora la stessa, è ancora in corso e il
            # giocatore è ancora disconnesso.
            if self.game is game and game.phase in ACTIVE and self.players[i].conn is None:
                # Il giocatore assente si arrende d'ufficio: vince l'avversario.
                game.resign(i)
                # Comunica la fine della partita a tutti, motivo "timeout".
                await self._finish("timeout")

    async def leave(self, i: int) -> bool:
        """Abbandono volontario. Ritorna True se la stanza va eliminata.

        Se la partita è in corso il giocatore `i` perde per resa. La stanza va eliminata
        quando tutti i giocatori umani l'hanno lasciata.
        """
        # Uscire a partita in corso equivale ad arrendersi.
        if self.phase in ACTIVE:
            # Segna la sconfitta del giocatore che esce.
            self.game.resign(i)
            # Notifica il game_over a tutti, motivo "resign".
            await self._finish("resign")
        # Il giocatore che sta uscendo.
        p = self.players[i]
        # Non riceverà più messaggi.
        p.conn = None
        # Segna l'abbandono volontario (disconnect non avvierà la grazia).
        p.left = True
        # Un giocatore uscito non può chiedere la rivincita.
        p.rematch = False
        # L'avversario umano, se presente.
        other = self.players[1 - i]
        # Solo in pvp c'è un avversario umano da avvisare.
        if other and self.mode == "pvp":
            await other.send({"t": "opponent_left"})
        # True se tutti gli umani hanno lasciato: il chiamante eliminerà la stanza.
        return all(p.left for _, p in self.humans())

    # --- partita ----------------------------------------------------------

    async def place(self, i: int, ships: list[Ship]) -> None:
        """Registra la flotta piazzata dal giocatore `i`.

        Quando entrambe le flotte sono a posto la battaglia comincia: si annunciano la
        nuova fase, chi tira per primo e il turno.
        """
        # Il piazzamento è ammesso solo nella fase apposita (non in attesa né in battaglia).
        if self.phase != "placement":
            raise GameError("wrong_phase", "non è la fase di piazzamento")
        # Il motore di gioco valida la flotta (numero, dimensioni, posizioni) e la salva;
        # in caso di flotta non valida solleva GameError, che arriva al client.
        self.game.place(i, ships)
        # Conferma al giocatore che il suo piazzamento è stato accettato.
        await self.players[i].send({"t": "placement_ok"})
        # Se anche l'altro aveva già piazzato, il motore è passato alla fase "battle".
        if self.game.phase == "battle":
            # Annuncia a tutti l'inizio della battaglia.
            await self._broadcast({"t": "phase", "phase": "battle"})
            # Dice a ciascun umano se tocca a lui per primo (il server lo sceglie a caso).
            for j, p in self.humans():
                await p.send({"t": "battle_start", "you_first": self.game.turn == j})
            # Annuncia il turno e, se serve, fa partire la mossa dell'IA o il timer.
            await self._announce_turn()

    async def shoot(self, i: int, r: int, c: int) -> None:
        """Il giocatore `i` spara sulla cella (riga `r`, colonna `c`) dell'avversario."""
        # Si può sparare solo durante la battaglia.
        if self.phase != "battle":
            raise GameError("wrong_phase", "la battaglia non è in corso")
        # Il motore verifica il turno e la cella e calcola l'esito (miss, hit o sunk);
        # se non è il turno di `i` o la cella non è valida solleva GameError.
        res = self.game.shoot(i, r, c)
        # Comunica l'esito e fa avanzare la partita.
        await self._after_shot(i, r, c, res)

    async def _after_shot(self, i: int, r: int, c: int, res: ShotResult) -> None:
        """Comunica l'esito di un colpo (umano o IA) e prosegue con turno o fine partita."""
        # Conta il colpo: serve al timer di turno per capire se nel frattempo si è giocato.
        self.moves += 1
        # Parte comune del messaggio: cella colpita ed esito.
        msg = {"t": "shot_result", "r": r, "c": c, "result": res.result}
        # Se il colpo ha affondato una nave ne rivela dimensione e celle (solo ora).
        if res.ship:
            msg["sunk"] = _sunk(res.ship)
        # A ogni umano invia una copia del messaggio con "by": "you" se ha sparato lui,
        # "opp" se ha sparato l'avversario. {**msg, ...} crea un nuovo dizionario.
        for j, p in self.humans():
            await p.send({**msg, "by": _who(j, i)})
        # Se il colpo ha affondato l'ultima nave la partita è finita...
        if self.game.phase == "finished":
            await self._finish("all_sunk")
        # ...altrimenti si annuncia di chi è il turno successivo.
        else:
            await self._announce_turn()

    async def _announce_turn(self) -> None:
        """Comunica a chi tocca e avvia l'eventuale task legato al turno.

        Contro l'IA, se tocca all'IA, pianifica la sua mossa; in pvp, se è configurato un
        tempo massimo per turno (TURN_TIMEOUT_S > 0), avvia il relativo timer.
        """
        # Ogni umano riceve "you" se tocca a lui, "opp" se tocca all'avversario.
        for j, p in self.humans():
            await p.send({"t": "turn", "who": _who(j, self.game.turn)})
        # Contro l'IA, se il turno è del giocatore 1 (l'IA), la mossa parte in background:
        # non si può eseguirla qui perché il chiamante sta tenendo il lock.
        if self.mode == "ai" and self.game.turn == 1:
            self._spawn(self._ai_move(self.game))
        # In pvp con timeout attivo parte un timer che ricorda partita e mosse attuali.
        elif self.mode == "pvp" and config.TURN_TIMEOUT_S > 0:
            self._spawn(self._turn_timer(self.game, self.moves))

    async def _ai_move(self, game: Game) -> None:
        """Task in background: dopo una breve pausa l'IA sceglie la cella e spara."""
        # Pausa di AI_DELAY_S secondi: una risposta istantanea sembrerebbe innaturale.
        await asyncio.sleep(config.AI_DELAY_S)  # ritmo naturale
        # Prende il lock come qualsiasi altro evento della stanza.
        async with self.lock:
            # Durante la pausa le cose possono essere cambiate: se la partita non è più
            # quella di partenza, non è più in battaglia o non tocca all'IA, si esce.
            if self.game is not game or game.phase != "battle" or game.turn != 1:
                return
            # L'IA sceglie la cella da colpire in base alla sua strategia e memoria.
            r, c = self.ai.choose()
            # Esegue il colpo nella partita come giocatore 1.
            res = game.shoot(1, r, c)
            # Comunica all'IA l'esito, e le celle della nave se affondata, per decidere
            # meglio le mosse successive.
            self.ai.feedback(r, c, res.result, res.ship.cells if res.ship else None)
            # Una mossa dell'IA conta come attività della stanza.
            self.touch()
            # Notifica il colpo all'umano e prosegue (turno successivo o fine partita).
            await self._after_shot(1, r, c, res)

    async def _turn_timer(self, game: Game, moves: int) -> None:
        """Task in background (solo pvp): chi non tira entro TURN_TIMEOUT_S perde.

        `game` e `moves` fotografano la situazione all'avvio del timer: se nel frattempo
        è stato sparato un colpo (moves cambiato) o la partita è cambiata, non fa nulla.
        """
        # Attende il tempo massimo concesso per il turno.
        await asyncio.sleep(config.TURN_TIMEOUT_S)
        # Prende il lock della stanza prima di toccare lo stato.
        async with self.lock:
            # Stessa partita, ancora in battaglia e nessun colpo da quando è partito il
            # timer: il giocatore di turno è rimasto fermo troppo a lungo.
            if self.game is game and game.phase == "battle" and self.moves == moves:
                # Il giocatore di turno perde a tavolino.
                game.resign(game.turn)
                # Notifica la fine della partita con motivo "timeout".
                await self._finish("timeout")

    async def _finish(self, reason: str) -> None:
        """Chiude la partita: invia game_over a ciascuno e annuncia la fase "finished".

        Parametri:
            reason: motivo della fine: "all_sunk", "resign" oppure "timeout".
        """
        # Memorizza il motivo: serve a _game_over e agli snapshot successivi.
        self.reason = reason
        # Ogni umano riceve il proprio game_over (vincitore visto dal suo punto di vista
        # e navi del suo avversario).
        for j, p in self.humans():
            await p.send(self._game_over(j))
        # Annuncia a tutti il passaggio alla fase finale.
        await self._broadcast({"t": "phase", "phase": "finished"})
        # Registra nei log la fine della partita con motivo e numero di colpi.
        log.info("game_over room=%s reason=%s moves=%d", self.code, reason, self.moves)

    def _game_over(self, j: int) -> dict:
        """Costruisce il messaggio "game_over" per il giocatore `j`."""
        # unico punto in cui si rivelano le navi avversarie
        return {
            # Tipo del messaggio.
            "t": "game_over",
            # "you" se ha vinto `j`, "opp" se ha vinto l'avversario.
            "winner": _who(j, self.game.winner),
            # Motivo della fine (all_sunk, resign, timeout).
            "reason": self.reason,
            # Tutte le navi dell'avversario, anche quelle mai colpite: a partita finita
            # non c'è più nulla da nascondere.
            "opponent_ships": [s.to_dict() for s in self.game.boards[1 - j].ships],
        }

    async def rematch(self, i: int) -> None:
        """Il giocatore `i` chiede la rivincita.

        Se anche l'altro l'ha già chiesta (o si gioca contro l'IA) parte subito una nuova
        partita; altrimenti l'avversario riceve l'offerta di rivincita.
        """
        # La rivincita ha senso solo a partita conclusa.
        if self.phase != "finished":
            raise GameError("wrong_phase", "la partita non è finita")
        # L'avversario umano (None contro l'IA).
        other = self.players[1 - i]
        # In pvp serve un avversario ancora presente e connesso a cui proporla.
        if self.mode == "pvp" and (other is None or other.conn is None):
            raise GameError("wrong_phase", "l'avversario ha lasciato la partita")
        # Registra la richiesta del giocatore `i`.
        self.players[i].rematch = True
        # Fotografa l'elenco degli umani presenti.
        humans = self.humans()
        # Si riparte se tutti gli umani hanno chiesto la rivincita e, in pvp, se ci sono
        # entrambi i giocatori (contro l'IA basta la richiesta dell'unico umano).
        if all(p.rematch for _, p in humans) and (self.mode == "ai" or len(humans) == 2):
            # Azzera le richieste, pronte per la rivincita successiva.
            for _, p in humans:
                p.rematch = False
            # Nuova partita da zero (contro l'IA: nuova flotta e nuova IA).
            self._new_game()
            # Avvisa tutti che la rivincita è partita...
            await self._broadcast({"t": "rematch_start"})
            # ...e che si torna alla fase di piazzamento.
            await self._broadcast({"t": "phase", "phase": "placement"})
        # Altrimenti si aspetta la risposta dell'avversario.
        else:
            # Gli notifica l'offerta (in modalità ai qui non si arriva mai).
            await self.players[1 - i].send({"t": "rematch_offered"})

    def snapshot(self, i: int) -> dict:
        """Stato completo per il giocatore i: solo ciò che gli spetta sapere.

        Inviato dopo una riconnessione (resume) per permettere al client di ricostruire
        l'intera schermata. Non contiene mai il token né le navi avversarie non ancora
        affondate (salvo a partita finita, dentro "game_over").
        """
        # Alias breve per la partita corrente.
        g = self.game
        # La propria griglia e quella dell'avversario.
        mine, theirs = g.boards[i], g.boards[1 - i]
        # L'avversario umano (None se assente o contro l'IA).
        other = self.players[1 - i]
        # Lo stato vero e proprio, campo per campo.
        state = {
            # Tipo del messaggio.
            "t": "state",
            # Codice della stanza.
            "code": self.code,
            # Lettera del proprio posto ("A" o "B").
            "you": "AB"[i],
            # Modalità di gioco.
            "mode": self.mode,
            # Livello dell'IA (None in pvp).
            "level": self.level,
            # Regola sulle navi adiacenti di questa stanza.
            "adjacent": self.rules.allow_adjacent,
            # Fase corrente (waiting, placement, battle, finished).
            "phase": self.phase,
            # Il proprio nick.
            "nick": self.players[i].nick,
            # Il nick dell'avversario, se c'è.
            "opponent_nick": other.nick if other else None,
            # L'IA è sempre "connessa"; un umano lo è se ha una connessione aperta.
            "opponent_connected": self.mode == "ai" or bool(other and other.conn),
            # True se il giocatore ha già piazzato la sua flotta.
            "placed": bool(mine.ships),
            # Le proprie navi: le conosce già, quindi si possono inviare tutte.
            "my_ships": [s.to_dict() for s in mine.ships],
            # Colpi ricevuti sulla propria griglia, con il loro esito.
            "shots_received": [{"r": r, "c": c, "result": v} for (r, c), v in mine.shots.items()],
            # Colpi sparati sulla griglia avversaria, con il loro esito.
            "shots_fired": [{"r": r, "c": c, "result": v} for (r, c), v in theirs.shots.items()],
            # Delle navi avversarie si rivelano solo quelle già affondate.
            "opponent_sunk": [_sunk(s) for s in theirs.ships if s.sunk],
            # Di chi è il turno, ma solo durante la battaglia (altrimenti None).
            "turn": _who(i, g.turn) if g.phase == "battle" else None,
            # True se l'avversario ha proposto la rivincita.
            "rematch_offered": bool(other and other.rematch),
            # True se il giocatore stesso ha già chiesto la rivincita.
            "rematch_sent": self.players[i].rematch,
        }
        # A partita finita aggiunge il game_over (con vincitore e tutte le navi avversarie).
        if g.phase == "finished":
            state["game_over"] = self._game_over(i)
        # Restituisce lo stato da inviare al client.
        return state
