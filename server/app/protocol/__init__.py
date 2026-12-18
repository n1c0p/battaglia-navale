# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Protocollo WebSocket v1: validazione dei messaggi client -> server.

I messaggi server -> client sono dict semplici costruiti in app.rooms e app.ws.
"""

from __future__ import annotations

from pydantic import TypeAdapter

from app.protocol.messages import (
    ClientMessage,
    CreateRoom,
    JoinRoom,
    Leave,
    Ping,
    Place,
    Rematch,
    Resume,
    ShipIn,
    Shoot,
)

_adapter: TypeAdapter[ClientMessage] = TypeAdapter(ClientMessage)


def parse(text: str) -> ClientMessage:
    """Valida un frame JSON. Solleva pydantic.ValidationError se non valido."""
    return _adapter.validate_json(text)


def error(code: str, message: str = "") -> dict:
    return {"t": "error", "code": code, "message": message or code}


__all__ = [
    "ClientMessage",
    "CreateRoom",
    "JoinRoom",
    "Leave",
    "Ping",
    "Place",
    "Rematch",
    "Resume",
    "ShipIn",
    "Shoot",
    "error",
    "parse",
]
