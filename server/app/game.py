# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Regole di Battaglia Navale in Python puro: nessuna dipendenza web."""

from __future__ import annotations

import random
from collections import Counter
from dataclasses import dataclass, field
from typing import Literal

Cell = tuple[int, int]
ShotOutcome = Literal["miss", "hit", "sunk"]


class GameError(Exception):
    """Violazione delle regole. `code` coincide con i codici d'errore del protocollo."""

    def __init__(self, code: str, message: str = ""):
        super().__init__(message or code)
        self.code = code


@dataclass(frozen=True)
class Rules:
    size: int = 10
    fleet: tuple[int, ...] = (5, 4, 3, 3, 2)
    allow_adjacent: bool = True
    extra_turn_on_hit: bool = False


@dataclass
class Ship:
    size: int
    r: int
    c: int
    horizontal: bool
    hits: set[Cell] = field(default_factory=set)

    @property
    def cells(self) -> list[Cell]:
        if self.horizontal:
            return [(self.r, self.c + i) for i in range(self.size)]
        return [(self.r + i, self.c) for i in range(self.size)]

    @property
    def sunk(self) -> bool:
        return len(self.hits) == self.size

    def to_dict(self) -> dict:
        return {"size": self.size, "r": self.r, "c": self.c, "horizontal": self.horizontal}


@dataclass(frozen=True)
class ShotResult:
    result: ShotOutcome
    ship: Ship | None = None  # valorizzata solo se result == "sunk"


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


Phase = Literal["placement", "battle", "finished"]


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
