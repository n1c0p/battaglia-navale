# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Ciclo di vita di una connessione WebSocket: Origin, rate limit, parsing, dispatch."""

from __future__ import annotations

import logging
import time

from fastapi import WebSocket
from pydantic import ValidationError

from app import config
from app.game import GameError, Ship
from app.protocol import (
    CreateRoom,
    JoinRoom,
    Leave,
    Ping,
    Place,
    Rematch,
    Resume,
    Shoot,
    error,
    parse,
)
from app.rooms import Player, Room, RoomManager

log = logging.getLogger("battaglianavale.ws")

POLICY_VIOLATION = 1008
REPLACED = 4000  # sessione ripresa da un'altra connessione


def client_ip(ws: WebSocket) -> str:
    # nginx aggiunge l'IP reale in coda a X-Forwarded-For; usato solo per i log
    xff = ws.headers.get("x-forwarded-for", "")
    return xff.rsplit(",", 1)[-1].strip() or (ws.client.host if ws.client else "?")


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


async def handle(ws: WebSocket, manager: RoomManager) -> None:
    ip = client_ip(ws)
    # CORS non protegge i WebSocket: l'Origin va controllato a mano
    if ws.headers.get("origin") not in config.ALLOWED_ORIGINS:
        log.warning("ws_rejected reason=origin ip=%s", ip)
        await ws.close(code=POLICY_VIOLATION)
        return
    await ws.accept()
    conn = Connection(ws)
    log.info("ws_open ip=%s", ip)
    try:
        while True:
            frame = await ws.receive()
            if frame["type"] == "websocket.disconnect":
                break
            if not conn.allow():
                conn.violations += 1
                await conn.send(error("rate_limited", "troppi messaggi"))
                if conn.violations >= config.RATE_MAX_VIOLATIONS:
                    log.warning("ws_closed reason=rate_limit ip=%s", ip)
                    await ws.close(code=POLICY_VIOLATION)
                    break
                continue
            text = frame.get("text")
            if text is None or len(text.encode()) > config.MAX_FRAME_BYTES:
                await conn.send(error("bad_message", "frame non valido o troppo grande"))
                continue
            try:
                msg = parse(text)
            except ValidationError as e:
                await conn.send(error("bad_message", e.errors()[0]["msg"] if e.errors() else ""))
                continue
            try:
                await dispatch(conn, msg, manager)
            except GameError as e:
                await conn.send(error(e.code, str(e)))
    finally:
        await _detach(conn, manager)
        log.info("ws_close ip=%s", ip)


async def _detach(conn: Connection, manager: RoomManager) -> None:
    """La connessione esce dalla stanza senza abbandonarla (resume possibile)."""
    room = manager.rooms.get(conn.code) if conn.code else None
    conn.code = None
    if room:
        async with room.lock:
            await room.disconnect(conn.idx, conn)


async def _leave(conn: Connection, manager: RoomManager) -> None:
    room = manager.rooms.get(conn.code) if conn.code else None
    conn.code = None
    if room:
        async with room.lock:
            room.touch()
            if await room.leave(conn.idx):
                manager.delete(room.code)


def _current(conn: Connection, manager: RoomManager) -> Room:
    if conn.code is None:
        raise GameError("wrong_phase", "nessuna stanza attiva")
    return manager.get(conn.code)


async def dispatch(conn: Connection, msg, manager: RoomManager) -> None:
    match msg:
        case Ping():
            await conn.send({"t": "pong"})

        case CreateRoom():
            await _leave(conn, manager)
            room = manager.create(msg.mode, msg.level, msg.adjacent)
            async with room.lock:
                p = room.players[0] = Player(msg.nick)
                p.conn = conn
                conn.code, conn.idx = room.code, 0
                await conn.send(room.room_joined(0))
                await conn.send({"t": "phase", "phase": room.phase})

        case JoinRoom():
            room = manager.get(msg.code)
            await _leave(conn, manager)
            async with room.lock:
                room.touch()
                conn.idx = await room.join(msg.nick, conn)
                conn.code = room.code

        case Resume():
            room = manager.get(msg.code)
            idx = room.find_token(msg.token)
            if idx is None:
                raise GameError("room_not_found", "stanza inesistente o token non valido")
            if conn.code != room.code or conn.idx != idx:
                await _detach(conn, manager)
            async with room.lock:
                room.touch()
                old = room.players[idx].conn
                conn.code, conn.idx = room.code, idx
                await room.resume(idx, conn)
            if isinstance(old, Connection) and old is not conn:
                old.code = None
                try:
                    await old.ws.close(code=REPLACED)
                except Exception:
                    pass

        case Leave():
            await _leave(conn, manager)

        case Place():
            room = _current(conn, manager)
            async with room.lock:
                room.touch()
                ships = [Ship(s.size, s.r, s.c, s.horizontal) for s in msg.ships]
                await room.place(conn.idx, ships)

        case Shoot():
            room = _current(conn, manager)
            async with room.lock:
                room.touch()
                await room.shoot(conn.idx, msg.r, msg.c)

        case Rematch():
            room = _current(conn, manager)
            async with room.lock:
                room.touch()
                await room.rematch(conn.idx)
