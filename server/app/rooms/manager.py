# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Registro in memoria delle stanze: creazione, ricerca, pulizia."""

from __future__ import annotations

import dataclasses
import logging
import secrets
import time
from typing import Literal

from app import config
from app.game import GameError
from app.rooms.room import Room

log = logging.getLogger("battaglianavale.rooms")


CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # senza 0/O e 1/I/L


CODE_LEN = 5


class RoomManager:
    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}

    def create(
        self, mode: Literal["pvp", "ai"], level: int | None, adjacent: bool | None = None
    ) -> Room:
        if len(self.rooms) >= config.MAX_ROOMS:
            raise GameError("room_full", "troppe stanze attive, riprova più tardi")
        while True:
            code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))
            if code not in self.rooms:
                break
        rules = config.RULES
        if adjacent is not None:
            rules = dataclasses.replace(rules, allow_adjacent=adjacent)
        room = self.rooms[code] = Room(code, mode, level if mode == "ai" else None, rules)
        log.info(
            "room_created room=%s mode=%s level=%s adjacent=%s",
            code,
            mode,
            room.level,
            rules.allow_adjacent,
        )
        return room

    def get(self, code: str) -> Room:
        room = self.rooms.get(code)
        if room is None:
            raise GameError("room_not_found", "stanza inesistente o scaduta")
        return room

    def delete(self, code: str) -> None:
        room = self.rooms.pop(code, None)
        if room:
            room.close()
            log.info("room_deleted room=%s", code)

    def cleanup(self, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        for code, room in list(self.rooms.items()):
            idle = now - room.last_activity
            if (
                idle > config.IDLE_TTL_S
                or (room.phase == "waiting" and idle > config.WAITING_TTL_S)
                or (room.phase == "finished" and not room.connected())
            ):
                self.delete(code)
