# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Gestione delle connessioni WebSocket."""

from app.ws.connection import Connection
from app.ws.handler import handle

__all__ = ["Connection", "handle"]
