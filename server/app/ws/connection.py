# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Una connessione WebSocket aperta: invio sicuro e rate limit."""

from __future__ import annotations

import time

from fastapi import WebSocket

from app import config


class Connection:
    def __init__(self, ws: WebSocket):
        self.ws = ws
        self.code: str | None = None  # stanza corrente
        self.idx = 0  # 0 = A, 1 = B
        self.tokens = float(config.RATE_BURST)
        self.last = time.monotonic()
        self.violations = 0

    async def send(self, msg: dict) -> None:
        try:
            await self.ws.send_json(msg)
        except Exception:  # connessione già chiusa: ci pensa disconnect/grazia
            pass

    def allow(self) -> bool:
        """Token bucket: RATE_PER_S messaggi/s, burst RATE_BURST."""
        now = time.monotonic()
        self.tokens = min(config.RATE_BURST, self.tokens + (now - self.last) * config.RATE_PER_S)
        self.last = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True
