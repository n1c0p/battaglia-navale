# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Modelli pydantic dei messaggi client -> server (protocollo v1)."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.protocol.fields import Coord, Nick, RoomCode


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
