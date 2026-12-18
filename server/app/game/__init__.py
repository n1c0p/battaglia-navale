# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Logica di gioco di Battaglia Navale in Python puro: nessuna dipendenza web."""

from app.game.board import Board
from app.game.errors import GameError
from app.game.game import Game
from app.game.rules import Rules
from app.game.ship import Ship
from app.game.shot_result import ShotResult
from app.game.types import Cell, Phase, ShotOutcome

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
