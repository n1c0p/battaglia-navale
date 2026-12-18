# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Logica di gioco di Battaglia Navale in Python puro: nessuna dipendenza web.

Il pacchetto non importa FastAPI né altro codice di rete, quindi si può usare e testare
direttamente dal terminale o con pytest. Qui si riesportano le classi principali, così
chi lo usa può scrivere `from app.game import Game` invece del percorso completo del modulo.
"""

# Griglia di un giocatore: navi e colpi ricevuti.
from app.game.board import Board

# Eccezione per le violazioni delle regole, con codici d'errore del protocollo.
from app.game.errors import GameError

# Partita: fasi, turni e vincitore.
from app.game.game import Game

# Parametri configurabili della partita.
from app.game.rules import Rules

# Nave con posizione, orientamento e colpi subiti.
from app.game.ship import Ship

# Esito di un colpo.
from app.game.shot_result import ShotResult

# Alias di tipo di base.
from app.game.types import Cell, Phase, ShotOutcome

# Elenco dei nomi pubblici del pacchetto: è ciò che esporta `from app.game import *` e
# segnala agli strumenti di analisi che questi import sono voluti (non inutilizzati).
__all__ = [
    "Board",
    "Cell",
    "Game",
    "GameError",
    "Phase",
    "Rules",
    "Ship",
    "ShotOutcome",
    "ShotResult",
]
