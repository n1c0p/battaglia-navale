# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 1 (facile) e base comune di tutte le IA.

Interfaccia: `choose() -> (r, c)` e `feedback(r, c, result, sunk_cells)`.
"""

from __future__ import annotations

import random
from collections import Counter

from app.game import Cell, Rules, ShotOutcome


class AI:
    """Livello 1 (facile): cella casuale non ancora sparata. Base degli altri livelli."""

    # Se le navi non possono toccarsi, le celle attorno a una nave affondata sono acqua
    # certa: i livelli 2-4 lo sanno e non ci sparano.
    USES_NO_TOUCH_RULE = False

    def __init__(self, rules: Rules | None = None, rng: random.Random | None = None):
        self.rules = rules or Rules()
        self.rng = rng or random.Random()
        n = self.rules.size
        self.unshot: set[Cell] = {(r, c) for r in range(n) for c in range(n)}
        self.misses: set[Cell] = set()
        self.open_hits: set[Cell] = set()  # colpi a segno su navi non ancora affondate
        self.sunk: set[Cell] = set()
        self.remaining = Counter(self.rules.fleet)

    def choose(self) -> Cell:
        return self.rng.choice(sorted(self.unshot))

    def feedback(
        self, r: int, c: int, result: ShotOutcome, sunk_cells: list[Cell] | None = None
    ) -> None:
        """`sunk_cells`: celle della nave affondata (il server le conosce e le comunica)."""
        self.unshot.discard((r, c))
        if result == "miss":
            self.misses.add((r, c))
        elif result == "hit":
            self.open_hits.add((r, c))
        else:
            cells = set(sunk_cells or [(r, c)])
            self.open_hits -= cells
            self.sunk |= cells
            if self.USES_NO_TOUCH_RULE and not self.rules.allow_adjacent:
                halo = {
                    (r + dr, c + dc) for r, c in cells for dr in (-1, 0, 1) for dc in (-1, 0, 1)
                } - cells
                self.misses |= halo & self.unshot
                self.unshot -= halo
            size = len(cells)
            if self.remaining[size]:
                self.remaining[size] -= 1
