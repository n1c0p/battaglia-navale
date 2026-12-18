# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Tipi di base condivisi dalla logica di gioco."""

from __future__ import annotations

from typing import Literal

Cell = tuple[int, int]


ShotOutcome = Literal["miss", "hit", "sunk"]


Phase = Literal["placement", "battle", "finished"]
