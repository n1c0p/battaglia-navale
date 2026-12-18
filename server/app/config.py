# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Configurazione da variabili d'ambiente."""

import os

from app.game import Rules


def _flag(name: str, default: bool) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


RULES = Rules(
    allow_adjacent=_flag("ALLOW_ADJACENT_SHIPS", True),
    extra_turn_on_hit=_flag("EXTRA_TURN_ON_HIT", False),
)
