# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 2 (medio): caccia e bersaglio."""

from __future__ import annotations

from app.ai.base import AI
from app.game import Cell

DIRS = ((0, 1), (1, 0), (0, -1), (-1, 0))


class HuntTargetAI(AI):
    """Livello 2 (medio): caccia casuale; dopo un colpo spara sulle adiacenti,
    dopo il secondo colpo allineato segue la direzione."""

    USES_NO_TOUCH_RULE = True

    def choose(self) -> Cell:
        target = self._target_cells()
        if target:
            return self.rng.choice(sorted(target))
        return self._hunt()

    def _hunt(self) -> Cell:
        return super().choose()

    def _target_cells(self) -> set[Cell]:
        line: set[Cell] = set()
        for r, c in self.open_hits:
            for dr, dc in DIRS:
                if (r + dr, c + dc) not in self.open_hits:
                    continue
                # due colpi allineati: prosegui oltre l'estremo opposto
                end = (r - dr, c - dc)
                if end in self.unshot:
                    line.add(end)
        if line:
            return line
        return {
            (r + dr, c + dc)
            for r, c in self.open_hits
            for dr, dc in DIRS
            if (r + dr, c + dc) in self.unshot
        }
