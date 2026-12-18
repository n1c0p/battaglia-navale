# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Stanze in memoria: giocatori, token, turni, disconnessioni, IA, pulizia.

Questo pacchetto raccoglie tutto ciò che riguarda le "stanze" di gioco. Una stanza è
il luogo in cui due giocatori (o un giocatore e l'IA del server) disputano una partita.
Le stanze vivono solo in memoria: il server gira con un unico worker uvicorn, quindi un
semplice dizionario Python basta a tenerle tutte; se il processo si riavvia, le stanze
vanno perse (scelta voluta: nessun database da gestire).

Il file `__init__.py` si limita a ri-esportare le classi principali, così il resto del
codice può scrivere `from app.rooms import Room` invece del percorso completo del modulo.
"""

# Conn: interfaccia (Protocol) di una connessione, cioè "qualcosa con un metodo send".
from app.rooms.conn import Conn

# RoomManager: il registro di tutte le stanze (crea, cerca, elimina, pulisce).
from app.rooms.manager import RoomManager

# Player: un giocatore umano (nick, token segreto, connessione corrente).
from app.rooms.player import Player

# Room: una singola stanza con i suoi giocatori, la partita e la logica dei turni.
from app.rooms.room import Room

# __all__ dichiara l'API pubblica del pacchetto: sono i nomi importati da
# `from app.rooms import *` e quelli che i linter considerano esportati di proposito.
__all__ = ["Conn", "Player", "Room", "RoomManager"]
