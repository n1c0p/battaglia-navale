# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""IA di Battaglia Navale, livelli 1-4. Python puro, nessuna dipendenza web."""

from __future__ import annotations

import random

from app.ai.base import AI
from app.ai.hunt_target import HuntTargetAI
from app.ai.parity import ParityAI
from app.ai.probability import ProbabilityAI
from app.game import Rules

LEVELS: dict[int, type[AI]] = {1: AI, 2: HuntTargetAI, 3: ParityAI, 4: ProbabilityAI}


def make_ai(level: int, rules: Rules | None = None, rng: random.Random | None = None) -> AI:
    return LEVELS[level](rules, rng)


__all__ = ["AI", "LEVELS", "HuntTargetAI", "ParityAI", "ProbabilityAI", "make_ai"]
