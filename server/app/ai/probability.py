# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 4 (esperto): mappa di probabilità."""

from __future__ import annotations

from collections import Counter

from app.ai.base import AI
from app.game import Cell


class ProbabilityAI(AI):
    """Livello 4 (esperto): mappa di probabilità sui posizionamenti ancora possibili."""

    USES_NO_TOUCH_RULE = True

    HIT_WEIGHT = 50

    def choose(self) -> Cell:
        n = self.rules.size
        blocked = self.misses | self.sunk
        scores: Counter[Cell] = Counter()
        for size, count in self.remaining.items():
            if not count:
                continue
            for horizontal in (True, False):
                for r in range(n - (0 if horizontal else size - 1)):
                    for c in range(n - (size - 1 if horizontal else 0)):
                        cells = [(r, c + i) if horizontal else (r + i, c) for i in range(size)]
                        if any(cell in blocked for cell in cells):
                            continue
                        covered = sum(cell in self.open_hits for cell in cells)
                        if self.open_hits and not covered:
                            continue  # in caccia a una nave colpita: solo posizionamenti utili
                        weight = count * (self.HIT_WEIGHT**covered)
                        for cell in cells:
                            if cell in self.unshot:
                                scores[cell] += weight
        if not scores:  # stato incoerente (es. affondamento senza celle): ripiega
            return super().choose()
        best = max(scores.values())
        return self.rng.choice(sorted(cell for cell, s in scores.items() if s == best))
