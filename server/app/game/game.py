# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Partita tra due giocatori: fasi, turni, vincitore."""

from __future__ import annotations

import random

from app.game.board import Board
from app.game.errors import GameError
from app.game.rules import Rules
from app.game.ship import Ship
from app.game.shot_result import ShotResult
from app.game.types import Phase


class Game:
    """Partita tra i giocatori 0 e 1. `boards[i]` è la board del giocatore i."""

    def __init__(self, rules: Rules | None = None, rng: random.Random | None = None):
        self.rules = rules = rules or Rules()
        self.rng = rng or random.Random()
        self.boards = [Board(rules), Board(rules)]
        self.phase: Phase = "placement"
        self.turn = 0
        self.winner: int | None = None

    def place(self, player: int, ships: list[Ship]) -> None:
        if self.phase != "placement":
            raise GameError("wrong_phase")
        self.boards[player].place_fleet(ships)
        if all(b.ships for b in self.boards):
            self.phase = "battle"
            self.turn = self.rng.randrange(2)  # chi inizia lo decide il server, a caso

    def shoot(self, player: int, r: int, c: int) -> ShotResult:
        if self.phase != "battle":
            raise GameError("wrong_phase")
        if player != self.turn:
            raise GameError("not_your_turn")
        target = self.boards[1 - player]
        res = target.shoot(r, c)
        if target.all_sunk:
            self.phase = "finished"
            self.winner = player
        elif not (self.rules.extra_turn_on_hit and res.result != "miss"):
            self.turn = 1 - player
        return res

    def resign(self, player: int) -> None:
        self.phase = "finished"
        self.winner = 1 - player
