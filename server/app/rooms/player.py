# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Giocatore umano di una stanza: nick, token e connessione corrente."""

from __future__ import annotations

import asyncio
import secrets

from app.rooms.conn import Conn


class Player:
    def __init__(self, nick: str):
        self.nick = nick
        self.token = secrets.token_urlsafe(24)  # unica credenziale, mai inviata all'avversario
        self.conn: Conn | None = None
        self.left = False
        self.rematch = False
        self.grace_task: asyncio.Task | None = None

    async def send(self, msg: dict) -> None:
        if self.conn is not None:
            await self.conn.send(msg)
