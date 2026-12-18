# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Configurazione da variabili d'ambiente. Nessun segreto."""

import os
from pathlib import Path

from app.game import Rules


def _flag(name: str, default: bool) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


def _num(name: str, default: float) -> float:
    return float(os.environ.get(name, default))


RULES = Rules(
    allow_adjacent=_flag("ALLOW_ADJACENT_SHIPS", True),
    extra_turn_on_hit=_flag("EXTRA_TURN_ON_HIT", False),
)

# Nessun default: senza ALLOWED_ORIGINS il server rifiuta ogni WebSocket (vedi main.py).
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
LOG_LEVEL = os.environ.get("LOG_LEVEL", "info").upper()
STATIC_DIR = Path(os.environ.get("STATIC_DIR", Path(__file__).resolve().parents[2] / "web/dist"))

MAX_ROOMS = int(_num("MAX_ROOMS", 500))
MAX_FRAME_BYTES = 4096
GRACE_S = _num("GRACE_S", 60)  # finestra di riconnessione
TURN_TIMEOUT_S = _num("TURN_TIMEOUT_S", 0)  # 0 = disattivato
AI_DELAY_S = _num("AI_DELAY_S", 0.6)
WAITING_TTL_S = 15 * 60
IDLE_TTL_S = 30 * 60
CLEANUP_EVERY_S = 60

RATE_PER_S = 20
RATE_BURST = 40
RATE_MAX_VIOLATIONS = 10  # oltre: chiusura della connessione
