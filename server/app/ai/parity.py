# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 3 (difficile): caccia e bersaglio con parità a scacchiera."""

from __future__ import annotations

from app.ai.hunt_target import HuntTargetAI
from app.game import Cell


class ParityAI(HuntTargetAI):
    """Livello 3 (difficile): hunt/target con parità a scacchiera in caccia."""

    def _hunt(self) -> Cell:
        # ponytail: parità 2 fissa; usare la nave minima rimasta se serve più forza
        even = sorted(cell for cell in self.unshot if (cell[0] + cell[1]) % 2 == 0)
        return self.rng.choice(even) if even else super()._hunt()
