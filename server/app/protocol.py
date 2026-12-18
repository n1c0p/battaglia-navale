# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Protocollo WebSocket v1: modelli pydantic dei messaggi client -> server.

I messaggi server -> client sono dict semplici costruiti in rooms.py / ws_handler.py.
"""

from __future__ import annotations

import unicodedata
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, TypeAdapter, model_validator


def _clean_nick(v: str) -> str:
    v = "".join(ch for ch in v if not unicodedata.category(ch).startswith("C")).strip()
    if not 1 <= len(v) <= 20:
        raise ValueError("il nickname deve avere da 1 a 20 caratteri")
    return v


Nick = Annotated[str, Field(max_length=100), AfterValidator(_clean_nick)]
RoomCode = Annotated[str, Field(pattern=r"^[A-Za-z0-9]{5}$"), AfterValidator(lambda v: v.upper())]
Coord = Annotated[int, Field(ge=0, le=99)]  # i limiti veri li controlla game.py


class _Msg(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CreateRoom(_Msg):
    t: Literal["create_room"]
    nick: Nick
    mode: Literal["pvp", "ai"]
    level: Annotated[int, Field(ge=1, le=4)] | None = None
    adjacent: bool | None = None  # navi a contatto ammesse; None = default del server

    @model_validator(mode="after")
    def _level_for_ai(self) -> CreateRoom:
        if self.mode == "ai" and self.level is None:
            raise ValueError("level obbligatorio in modalità ai")
        return self


class JoinRoom(_Msg):
    t: Literal["join_room"]
    code: RoomCode
    nick: Nick


class Resume(_Msg):
    t: Literal["resume"]
    code: RoomCode
    token: Annotated[str, Field(min_length=1, max_length=64)]


class ShipIn(_Msg):
    size: Annotated[int, Field(ge=1, le=10)]
    r: Coord
    c: Coord
    horizontal: bool


class Place(_Msg):
    t: Literal["place"]
    ships: Annotated[list[ShipIn], Field(max_length=10)]


class Shoot(_Msg):
    t: Literal["shoot"]
    r: Coord
    c: Coord


class Rematch(_Msg):
    t: Literal["rematch"]


class Leave(_Msg):
    t: Literal["leave"]


class Ping(_Msg):
    t: Literal["ping"]


ClientMessage = Annotated[
    CreateRoom | JoinRoom | Resume | Place | Shoot | Rematch | Leave | Ping,
    Field(discriminator="t"),
]
_adapter: TypeAdapter[ClientMessage] = TypeAdapter(ClientMessage)


def parse(text: str) -> ClientMessage:
    """Valida un frame JSON. Solleva pydantic.ValidationError se non valido."""
    return _adapter.validate_json(text)


def error(code: str, message: str = "") -> dict:
    return {"t": "error", "code": code, "message": message or code}
