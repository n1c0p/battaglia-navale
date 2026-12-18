# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Modelli pydantic dei messaggi client -> server (protocollo v1).

Ogni messaggio è un oggetto JSON con un campo ``t`` (tipo) che dice di che
messaggio si tratta. Ogni classe qui sotto descrive un tipo di messaggio: quali
campi deve avere e con quali vincoli. Pydantic usa ``t`` per scegliere il modello
giusto (unione discriminata, vedi ``ClientMessage`` in fondo) e rifiuta qualsiasi
messaggio che non rispetti lo schema.
"""

# Permette di scrivere le annotazioni di tipo senza valutarle subito (serve anche
# per il tipo di ritorno CreateRoom dentro la classe stessa).
from __future__ import annotations

# Annotated aggiunge vincoli a un tipo; Literal ammette solo i valori elencati.
from typing import Annotated, Literal

# BaseModel è la base dei modelli pydantic; ConfigDict ne configura il comportamento;
# Field esprime vincoli sui campi; model_validator aggiunge controlli sull'intero modello.
from pydantic import BaseModel, ConfigDict, Field, model_validator

# Tipi di campo già validati, definiti in fields.py.
from app.protocol.fields import Coord, Nick, RoomCode


class _Msg(BaseModel):
    """Base comune di tutti i messaggi.

    ``extra="forbid"`` fa rifiutare ogni campo non previsto: un client non può
    infilare dati in più, e un errore di battitura nel nome di un campo viene
    segnalato invece di essere ignorato in silenzio.
    """

    model_config = ConfigDict(extra="forbid")


class CreateRoom(_Msg):
    """Richiesta di creare una nuova stanza e di entrarci come giocatore A."""

    # Valore fisso che identifica il tipo di messaggio.
    t: Literal["create_room"]
    # Nickname del creatore, pulito e validato (vedi fields.Nick).
    nick: Nick
    # "pvp" = contro un altro giocatore umano, "ai" = contro il computer.
    mode: Literal["pvp", "ai"]
    # Livello di difficoltà del computer, da 1 a 4; facoltativo (None) in pvp.
    level: Annotated[int, Field(ge=1, le=4)] | None = None
    adjacent: bool | None = None  # navi a contatto ammesse; None = default del server

    # Controllo che coinvolge più campi insieme, eseguito dopo quelli sui singoli campi.
    @model_validator(mode="after")
    def _level_for_ai(self) -> CreateRoom:
        """Rende obbligatorio ``level`` quando si gioca contro il computer.

        Returns:
            Il modello stesso, se valido.

        Raises:
            ValueError: se ``mode`` è "ai" ma ``level`` manca.
        """
        # Contro il computer serve sapere a che difficoltà giocare.
        if self.mode == "ai" and self.level is None:
            raise ValueError("level obbligatorio in modalità ai")
        # Un validatore "after" deve restituire il modello.
        return self


class JoinRoom(_Msg):
    """Richiesta di entrare in una stanza esistente come giocatore B."""

    t: Literal["join_room"]
    # Codice della stanza (5 caratteri alfanumerici, convertiti in maiuscolo).
    code: RoomCode
    # Nickname di chi entra.
    nick: Nick


class Resume(_Msg):
    """Ripresa di una sessione dopo una disconnessione (es. ricarica della pagina)."""

    t: Literal["resume"]
    # Stanza in cui il giocatore stava giocando.
    code: RoomCode
    # Token segreto ricevuto all'ingresso nella stanza: dimostra di essere quel
    # giocatore. Lunghezza limitata a 64 caratteri per scartare valori abnormi.
    token: Annotated[str, Field(min_length=1, max_length=64)]


class ShipIn(_Msg):
    """Una nave come inviata dal client dentro un messaggio ``place``.

    Non ha il campo ``t`` perché non è un messaggio a sé ma un elemento di lista.
    """

    # Lunghezza della nave in celle, da 1 a 10.
    size: Annotated[int, Field(ge=1, le=10)]
    # Riga della cella di partenza.
    r: Coord
    # Colonna della cella di partenza.
    c: Coord
    # True = la nave si estende verso destra, False = verso il basso.
    horizontal: bool


class Place(_Msg):
    """Schieramento della flotta all'inizio della partita."""

    t: Literal["place"]
    # Elenco delle navi: al massimo 10, così un client non può inviare liste enormi.
    # Che la flotta sia esattamente quella prevista lo verifica poi app.game.
    ships: Annotated[list[ShipIn], Field(max_length=10)]


class Shoot(_Msg):
    """Colpo sparato sulla griglia avversaria."""

    t: Literal["shoot"]
    # Riga della cella bersaglio.
    r: Coord
    # Colonna della cella bersaglio.
    c: Coord


class Rematch(_Msg):
    """Richiesta di rivincita a fine partita."""

    t: Literal["rematch"]


class Leave(_Msg):
    """Uscita volontaria dalla stanza (abbandono)."""

    t: Literal["leave"]


class Ping(_Msg):
    """Messaggio di keep-alive: il server risponde con ``pong``."""

    t: Literal["ping"]


# Tipo che rappresenta "uno qualsiasi dei messaggi validi". discriminator="t" dice
# a pydantic di leggere prima il campo t e di validare il messaggio solo con il
# modello corrispondente: è più veloce e produce errori più chiari che provare
# tutti i modelli uno dopo l'altro. Un valore di t sconosciuto è un errore.
ClientMessage = Annotated[
    CreateRoom | JoinRoom | Resume | Place | Shoot | Rematch | Leave | Ping,
    Field(discriminator="t"),
]
