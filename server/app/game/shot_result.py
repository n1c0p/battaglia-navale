# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Esito di un colpo."""

from __future__ import annotations

from dataclasses import dataclass

from app.game.ship import Ship
from app.game.types import ShotOutcome


@dataclass(frozen=True)
class ShotResult:
    result: ShotOutcome
    ship: Ship | None = None  # valorizzata solo se result == "sunk"
