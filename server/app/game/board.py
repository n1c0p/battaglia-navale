# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Griglia di un giocatore: piazzamento della flotta e colpi ricevuti."""

from __future__ import annotations

import random
from collections import Counter

from app.game.errors import GameError
from app.game.rules import Rules
from app.game.ship import Ship
from app.game.shot_result import ShotResult
from app.game.types import Cell, ShotOutcome


def _touching(a: Cell, b: Cell) -> bool:
    return abs(a[0] - b[0]) <= 1 and abs(a[1] - b[1]) <= 1


class Board:
    def __init__(self, rules: Rules | None = None):
        self.rules = rules or Rules()
        self.ships: list[Ship] = []
        self.shots: dict[Cell, ShotOutcome] = {}

    def in_bounds(self, r: int, c: int) -> bool:
        return 0 <= r < self.rules.size and 0 <= c < self.rules.size

    def can_place(self, ship: Ship) -> bool:
        if ship.size < 1 or not all(self.in_bounds(r, c) for r, c in ship.cells):
            return False
        cells = ship.cells
        for other in self.ships:
            for a in other.cells:
                for b in cells:
                    if a == b or (not self.rules.allow_adjacent and _touching(a, b)):
                        return False
        return True

    def place_fleet(self, ships: list[Ship]) -> None:
        """Valida e piazza un'intera flotta. Atomica: se fallisce la board resta vuota."""
        if self.ships:
            raise GameError("invalid_placement", "flotta già piazzata")
        if Counter(s.size for s in ships) != Counter(self.rules.fleet):
            raise GameError("invalid_placement", "la flotta non corrisponde alle regole")
        for s in ships:
            if not self.can_place(s):
                self.ships = []
                raise GameError("invalid_placement", f"nave non valida: {s.to_dict()}")
            self.ships.append(Ship(s.size, s.r, s.c, s.horizontal))

    def place_random(self, rng: random.Random | None = None) -> None:
        rng = rng or random.Random()
        # ponytail: tentativi casuali con riavvio; basta e avanza per 10x10 con 5 navi
        while True:
            self.ships = []
            for size in sorted(self.rules.fleet, reverse=True):
                for _ in range(200):
                    horizontal = rng.random() < 0.5
                    r = rng.randrange(self.rules.size - (0 if horizontal else size - 1))
                    c = rng.randrange(self.rules.size - (size - 1 if horizontal else 0))
                    ship = Ship(size, r, c, horizontal)
                    if self.can_place(ship):
                        self.ships.append(ship)
                        break
                else:
                    break
            if len(self.ships) == len(self.rules.fleet):
                return

    def shoot(self, r: int, c: int) -> ShotResult:
        if not self.in_bounds(r, c):
            raise GameError("bad_message", "coordinate fuori dalla griglia")
        if (r, c) in self.shots:
            raise GameError("already_shot", "cella già colpita")
        for ship in self.ships:
            if (r, c) in ship.cells:
                ship.hits.add((r, c))
                if ship.sunk:
                    self.shots[(r, c)] = "sunk"
                    return ShotResult("sunk", ship)
                self.shots[(r, c)] = "hit"
                return ShotResult("hit")
        self.shots[(r, c)] = "miss"
        return ShotResult("miss")

    @property
    def all_sunk(self) -> bool:
        return bool(self.ships) and all(s.sunk for s in self.ships)
