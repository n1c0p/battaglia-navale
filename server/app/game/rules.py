# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Regole configurabili di una partita."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Rules:
    size: int = 10
    fleet: tuple[int, ...] = (5, 4, 3, 3, 2)
    allow_adjacent: bool = True
    extra_turn_on_hit: bool = False
