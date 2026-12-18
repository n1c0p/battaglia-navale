# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Stanze in memoria: giocatori, token, turni, disconnessioni, IA, pulizia.

Ogni metodo pubblico di Room va chiamato tenendo `room.lock`: gli eventi di una
stanza sono elaborati uno alla volta (niente race tra due `shoot` simultanei).
I task in background (mossa IA, grazia, timeout di turno) prendono il lock da sé.
"""

from __future__ import annotations

import asyncio
import dataclasses
import logging
import secrets
import time
from collections.abc import Coroutine
from typing import Any, Literal, Protocol

from app import config
from app.ai import AI, make_ai
from app.game import Board, Game, GameError, Rules, Ship, ShotResult

log = logging.getLogger("battaglianavale.rooms")

CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # senza 0/O e 1/I/L
CODE_LEN = 5
ACTIVE = ("placement", "battle")


class Conn(Protocol):
    async def send(self, msg: dict) -> None: ...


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


def _who(viewer: int, actor: int) -> Literal["you", "opp"]:
    return "you" if viewer == actor else "opp"


def _sunk(ship: Ship) -> dict:
    return {"size": ship.size, "cells": [list(cell) for cell in ship.cells]}


class Room:
    def __init__(
        self,
        code: str,
        mode: Literal["pvp", "ai"],
        level: int | None = None,
        rules: Rules | None = None,
    ):
        self.code = code
        self.rules = rules or config.RULES  # regole della stanza, scelte da chi la crea
        self.mode = mode
        self.level = level
        self.players: list[Player | None] = [None, None]  # in modalità ai il giocatore 1 è l'IA
        self.lock = asyncio.Lock()
        self.tasks: set[asyncio.Task] = set()
        self.reason: str | None = None
        self.moves = 0
        self.ai: AI | None = None
        self.game: Game = self._new_game()
        self.touch()

    # --- utilità ---------------------------------------------------------

    def touch(self) -> None:
        self.last_activity = time.monotonic()

    @property
    def phase(self) -> str:
        if self.mode == "pvp" and self.players[1] is None:
            return "waiting"
        return self.game.phase

    def humans(self) -> list[tuple[int, Player]]:
        return [(i, p) for i, p in enumerate(self.players) if p is not None]

    def connected(self) -> bool:
        return any(p.conn is not None for _, p in self.humans())

    def find_token(self, token: str) -> int | None:
        for i, p in self.humans():
            if secrets.compare_digest(p.token, token):
                return i
        return None

    def _spawn(self, coro: Coroutine[Any, Any, None]) -> asyncio.Task:
        task = asyncio.create_task(coro)
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)
        return task

    def close(self) -> None:
        for task in list(self.tasks):
            task.cancel()

    async def _broadcast(self, msg: dict) -> None:
        for _, p in self.humans():
            await p.send(msg)

    def _new_game(self) -> Game:
        self.game = Game(self.rules)
        self.reason = None
        self.moves = 0
        if self.mode == "ai":
            board = Board(self.rules)
            board.place_random()  # l'IA piazza a caso
            self.game.place(1, board.ships)
            self.ai = make_ai(self.level or 1, self.rules)
        return self.game

    # --- ingresso e uscita -----------------------------------------------

    def room_joined(self, i: int) -> dict:
        other = self.players[1 - i]
        return {
            "t": "room_joined",
            "code": self.code,
            "token": self.players[i].token,
            "you": "AB"[i],
            "mode": self.mode,
            "level": self.level,
            "adjacent": self.rules.allow_adjacent,
            "opponent_nick": other.nick if other else None,
        }

    async def join(self, nick: str, conn: Conn) -> int:
        if self.mode != "pvp" or self.players[1] is not None:
            raise GameError("room_full", "stanza piena")
        p = self.players[1] = Player(nick)
        p.conn = conn
        await p.send(self.room_joined(1))
        await self.players[0].send({"t": "opponent_joined", "nick": nick})
        await self._broadcast({"t": "phase", "phase": "placement"})
        return 1

    async def resume(self, i: int, conn: Conn) -> None:
        p = self.players[i]
        was_away = p.conn is None
        p.conn = conn
        p.left = False
        if p.grace_task:
            p.grace_task.cancel()
            p.grace_task = None
        other = self.players[1 - i]
        if was_away and other and self.phase in (*ACTIVE, "finished"):
            await other.send({"t": "opponent_reconnected"})
        await p.send(self.snapshot(i))

    async def disconnect(self, i: int, conn: Conn) -> None:
        p = self.players[i]
        if p is None or p.conn is not conn:
            return  # connessione già sostituita da un resume
        p.conn = None
        other = self.players[1 - i]
        if self.phase in ACTIVE and not p.left:
            if other:
                await other.send({"t": "opponent_disconnected", "grace_s": config.GRACE_S})
            p.grace_task = self._spawn(self._grace_expired(i, self.game))
        elif self.phase == "finished" and other and not p.left:
            p.rematch = False
            await other.send({"t": "opponent_left"})  # niente rivincita possibile

    async def _grace_expired(self, i: int, game: Game) -> None:
        await asyncio.sleep(config.GRACE_S)
        async with self.lock:
            if self.game is game and game.phase in ACTIVE and self.players[i].conn is None:
                game.resign(i)
                await self._finish("timeout")

    async def leave(self, i: int) -> bool:
        """Abbandono volontario. Ritorna True se la stanza va eliminata."""
        if self.phase in ACTIVE:
            self.game.resign(i)
            await self._finish("resign")
        p = self.players[i]
        p.conn = None
        p.left = True
        p.rematch = False
        other = self.players[1 - i]
        if other and self.mode == "pvp":
            await other.send({"t": "opponent_left"})
        return all(p.left for _, p in self.humans())

    # --- partita ----------------------------------------------------------

    async def place(self, i: int, ships: list[Ship]) -> None:
        if self.phase != "placement":
            raise GameError("wrong_phase", "non è la fase di piazzamento")
        self.game.place(i, ships)
        await self.players[i].send({"t": "placement_ok"})
        if self.game.phase == "battle":
            await self._broadcast({"t": "phase", "phase": "battle"})
            for j, p in self.humans():
                await p.send({"t": "battle_start", "you_first": self.game.turn == j})
            await self._announce_turn()

    async def shoot(self, i: int, r: int, c: int) -> None:
        if self.phase != "battle":
            raise GameError("wrong_phase", "la battaglia non è in corso")
        res = self.game.shoot(i, r, c)
        await self._after_shot(i, r, c, res)

    async def _after_shot(self, i: int, r: int, c: int, res: ShotResult) -> None:
        self.moves += 1
        msg = {"t": "shot_result", "r": r, "c": c, "result": res.result}
        if res.ship:
            msg["sunk"] = _sunk(res.ship)
        for j, p in self.humans():
            await p.send({**msg, "by": _who(j, i)})
        if self.game.phase == "finished":
            await self._finish("all_sunk")
        else:
            await self._announce_turn()

    async def _announce_turn(self) -> None:
        for j, p in self.humans():
            await p.send({"t": "turn", "who": _who(j, self.game.turn)})
        if self.mode == "ai" and self.game.turn == 1:
            self._spawn(self._ai_move(self.game))
        elif self.mode == "pvp" and config.TURN_TIMEOUT_S > 0:
            self._spawn(self._turn_timer(self.game, self.moves))

    async def _ai_move(self, game: Game) -> None:
        await asyncio.sleep(config.AI_DELAY_S)  # ritmo naturale
        async with self.lock:
            if self.game is not game or game.phase != "battle" or game.turn != 1:
                return
            r, c = self.ai.choose()
            res = game.shoot(1, r, c)
            self.ai.feedback(r, c, res.result, res.ship.cells if res.ship else None)
            self.touch()
            await self._after_shot(1, r, c, res)

    async def _turn_timer(self, game: Game, moves: int) -> None:
        await asyncio.sleep(config.TURN_TIMEOUT_S)
        async with self.lock:
            if self.game is game and game.phase == "battle" and self.moves == moves:
                game.resign(game.turn)
                await self._finish("timeout")

    async def _finish(self, reason: str) -> None:
        self.reason = reason
        for j, p in self.humans():
            await p.send(self._game_over(j))
        await self._broadcast({"t": "phase", "phase": "finished"})
        log.info("game_over room=%s reason=%s moves=%d", self.code, reason, self.moves)

    def _game_over(self, j: int) -> dict:
        # unico punto in cui si rivelano le navi avversarie
        return {
            "t": "game_over",
            "winner": _who(j, self.game.winner),
            "reason": self.reason,
            "opponent_ships": [s.to_dict() for s in self.game.boards[1 - j].ships],
        }

    async def rematch(self, i: int) -> None:
        if self.phase != "finished":
            raise GameError("wrong_phase", "la partita non è finita")
        other = self.players[1 - i]
        if self.mode == "pvp" and (other is None or other.conn is None):
            raise GameError("wrong_phase", "l'avversario ha lasciato la partita")
        self.players[i].rematch = True
        humans = self.humans()
        if all(p.rematch for _, p in humans) and (self.mode == "ai" or len(humans) == 2):
            for _, p in humans:
                p.rematch = False
            self._new_game()
            await self._broadcast({"t": "rematch_start"})
            await self._broadcast({"t": "phase", "phase": "placement"})
        else:
            await self.players[1 - i].send({"t": "rematch_offered"})

    def snapshot(self, i: int) -> dict:
        """Stato completo per il giocatore i: solo ciò che gli spetta sapere."""
        g = self.game
        mine, theirs = g.boards[i], g.boards[1 - i]
        other = self.players[1 - i]
        state = {
            "t": "state",
            "code": self.code,
            "you": "AB"[i],
            "mode": self.mode,
            "level": self.level,
            "adjacent": self.rules.allow_adjacent,
            "phase": self.phase,
            "nick": self.players[i].nick,
            "opponent_nick": other.nick if other else None,
            "opponent_connected": self.mode == "ai" or bool(other and other.conn),
            "placed": bool(mine.ships),
            "my_ships": [s.to_dict() for s in mine.ships],
            "shots_received": [{"r": r, "c": c, "result": v} for (r, c), v in mine.shots.items()],
            "shots_fired": [{"r": r, "c": c, "result": v} for (r, c), v in theirs.shots.items()],
            "opponent_sunk": [_sunk(s) for s in theirs.ships if s.sunk],
            "turn": _who(i, g.turn) if g.phase == "battle" else None,
            "rematch_offered": bool(other and other.rematch),
            "rematch_sent": self.players[i].rematch,
        }
        if g.phase == "finished":
            state["game_over"] = self._game_over(i)
        return state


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
