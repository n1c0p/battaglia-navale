# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Nave sulla griglia."""

from __future__ import annotations

from dataclasses import dataclass, field

from app.game.types import Cell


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
