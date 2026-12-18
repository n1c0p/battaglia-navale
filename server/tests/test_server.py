# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Test di integrazione WebSocket con client simulati."""

import contextlib

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import config
from app.main import app, manager

ORIGIN = "http://test.local"
FLEET = [
    {"size": size, "r": 2 * i, "c": 0, "horizontal": True} for i, size in enumerate((5, 4, 3, 3, 2))
]
FLEET_CELLS = [(2 * i, c) for i, size in enumerate((5, 4, 3, 3, 2)) for c in range(size)]
MISS_CELLS = [(r, c) for r in (1, 3, 5, 7, 9) for c in range(10)]  # righe vuote in FLEET


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(config, "ALLOWED_ORIGINS", [ORIGIN])
    monkeypatch.setattr(config, "AI_DELAY_S", 0)
    monkeypatch.setattr(config, "GRACE_S", 60)
    monkeypatch.setattr(config, "RATE_PER_S", 10_000)  # le partite di test sparano a raffica
    manager.rooms.clear()
    with TestClient(app) as c:
        yield c
    manager.rooms.clear()


@pytest.fixture
def connect(client):
    with contextlib.ExitStack() as stack:

        def _connect(origin: str = ORIGIN):
            return stack.enter_context(client.websocket_connect("/ws", headers={"origin": origin}))

        yield _connect


def expect(ws, t: str, log: list | None = None) -> dict:
    """Legge messaggi fino a quello di tipo t (gli altri finiscono in log)."""
    for _ in range(500):
        msg = ws.receive_json()
        if log is not None:
            log.append(msg)
        if msg["t"] == t:
            return msg
    raise AssertionError(f"nessun messaggio {t}")


def create(ws, mode="pvp", level=None, nick="Ada") -> dict:
    ws.send_json({"t": "create_room", "nick": nick, "mode": mode, "level": level})
    joined = expect(ws, "room_joined")
    expect(ws, "phase")
    return joined


def pvp_battle(connect):
    """A crea, B entra, entrambi piazzano. Ritorna (a, b, joined_a, joined_b, primo)."""
    a, b = connect(), connect()
    ja = create(a)
    b.send_json({"t": "join_room", "code": ja["code"].lower(), "nick": "Bob"})
    jb = expect(b, "room_joined")
    assert jb["you"] == "B" and jb["opponent_nick"] == "Ada"
    assert "token" in jb and jb["token"] != ja["token"]
    assert expect(a, "opponent_joined")["nick"] == "Bob"
    assert expect(a, "phase")["phase"] == expect(b, "phase")["phase"] == "placement"
    for ws in (a, b):
        ws.send_json({"t": "place", "ships": FLEET})
        expect(ws, "placement_ok")
    starts = [expect(ws, "battle_start")["you_first"] for ws in (a, b)]
    assert sorted(starts) == [False, True]
    for ws in (a, b):
        expect(ws, "turn")
    first, second = (a, b) if starts[0] else (b, a)
    return a, b, ja, jb, first, second


def test_healthz(client):
    r = client.get("/healthz")
    assert r.status_code == 200 and r.json()["status"] == "ok"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["cache-control"] == "no-cache"


def test_origin_rejected(connect):
    with pytest.raises(WebSocketDisconnect) as e:
        connect("https://evil.example")
    assert e.value.code == 1008


def test_ping_and_bad_messages(connect):
    ws = connect()
    ws.send_json({"t": "ping"})
    assert ws.receive_json() == {"t": "pong"}
    for bad in ("{", '{"t":"nope"}', '{"t":"shoot","r":"x","c":0}', "x" * 5000):
        ws.send_text(bad)
        assert ws.receive_json()["code"] == "bad_message"
    ws.send_bytes(b"\x00")
    assert ws.receive_json()["code"] == "bad_message"
    ws.send_json({"t": "shoot", "r": 0, "c": 0})  # nessuna stanza
    assert ws.receive_json()["code"] == "wrong_phase"
    ws.send_json({"t": "ping"})  # la connessione è ancora viva
    assert ws.receive_json() == {"t": "pong"}


@pytest.mark.parametrize("level", [1, 2, 3, 4])
def test_full_game_vs_ai_without_leaks(connect, level):
    ws = connect()
    joined = create(ws, "ai", level)
    assert joined["mode"] == "ai" and joined["you"] == "A"
    ws.send_json({"t": "place", "ships": FLEET})
    expect(ws, "placement_ok")
    log: list[dict] = []
    targets = iter((r, c) for r in range(10) for c in range(10))
    fired = set()
    while True:
        msg = ws.receive_json()
        log.append(msg)
        if msg["t"] == "turn" and msg["who"] == "you":
            r, c = next(targets)
            fired.add((r, c))
            ws.send_json({"t": "shoot", "r": r, "c": c})
        elif msg["t"] == "game_over":
            break
        assert msg["t"] != "error", msg
    over = msg
    assert over["reason"] == "all_sunk" and len(over["opponent_ships"]) == 5
    # prima di game_over nessun messaggio rivela celle avversarie non ancora sparate
    for m in log[:-1]:
        assert "opponent_ships" not in m
        if m["t"] == "shot_result" and m["by"] == "you" and "sunk" in m:
            assert {tuple(cell) for cell in m["sunk"]["cells"]} <= fired


def test_pvp_full_game_and_rematch(connect):
    a, b, _, _, first, second = pvp_battle(connect)
    hits, misses = iter(FLEET_CELLS), iter(MISS_CELLS)
    shooter = first
    while True:
        r, c = next(hits) if shooter is first else next(misses)
        shooter.send_json({"t": "shoot", "r": r, "c": c})
        res = [expect(ws, "shot_result") for ws in (first, second)]
        assert res[0]["by"] != res[1]["by"] and res[0]["result"] == res[1]["result"]
        nxt = first.receive_json()
        if nxt["t"] == "game_over":
            break
        assert nxt["t"] == "turn"
        expect(second, "turn")
        shooter = second if shooter is first else first
    assert nxt["winner"] == "you" and nxt["reason"] == "all_sunk"
    lost = expect(second, "game_over")
    assert lost["winner"] == "opp" and len(lost["opponent_ships"]) == 5
    # rivincita: serve il sì di entrambi
    first.send_json({"t": "rematch"})
    expect(second, "rematch_offered")
    second.send_json({"t": "rematch"})
    for ws in (a, b):
        expect(ws, "rematch_start")
        assert expect(ws, "phase")["phase"] == "placement"


def test_turn_and_cell_errors(connect):
    _, _, _, _, first, second = pvp_battle(connect)
    second.send_json({"t": "shoot", "r": 0, "c": 0})
    assert expect(second, "error")["code"] == "not_your_turn"
    first.send_json({"t": "shoot", "r": 9, "c": 9})
    expect(first, "turn")
    expect(second, "turn")
    second.send_json({"t": "shoot", "r": 9, "c": 9})
    expect(second, "turn")
    expect(first, "turn")
    first.send_json({"t": "shoot", "r": 9, "c": 9})
    assert expect(first, "error")["code"] == "already_shot"
    first.send_json({"t": "shoot", "r": 10, "c": 0})
    assert expect(first, "error")["code"] == "bad_message"
    first.send_json({"t": "place", "ships": FLEET})
    assert expect(first, "error")["code"] == "wrong_phase"
    # la partita prosegue: tocca ancora a first
    first.send_json({"t": "shoot", "r": 8, "c": 9})
    assert expect(first, "shot_result")["result"] == "miss"


def test_join_errors_and_invalid_placement(connect):
    a, b, c = connect(), connect(), connect()
    code = create(a)["code"]
    c.send_json({"t": "join_room", "code": "ZZZZZ", "nick": "Eve"})
    assert expect(c, "error")["code"] == "room_not_found"
    b.send_json({"t": "join_room", "code": code, "nick": "Bob"})
    expect(b, "phase")
    c.send_json({"t": "join_room", "code": code, "nick": "Eve"})
    assert expect(c, "error")["code"] == "room_full"
    bad = [dict(s) for s in FLEET]
    bad[0]["c"] = 6  # esce dalla griglia
    a.send_json({"t": "place", "ships": bad})
    assert expect(a, "error")["code"] == "invalid_placement"
    a.send_json({"t": "place", "ships": FLEET[:4]})
    assert expect(a, "error")["code"] == "invalid_placement"


def test_max_rooms(connect, monkeypatch):
    monkeypatch.setattr(config, "MAX_ROOMS", 1)
    a, b = connect(), connect()
    create(a)
    b.send_json({"t": "create_room", "nick": "Bob", "mode": "pvp"})
    assert expect(b, "error")["code"] == "room_full"


def test_resume_after_disconnect(client, connect):
    a, b, ja, jb, first, _ = pvp_battle(connect)
    first.send_json({"t": "shoot", "r": 0, "c": 0})
    expect(a, "turn")
    expect(b, "turn")
    b.close()
    assert expect(a, "opponent_disconnected")["grace_s"] == 60
    b2 = connect()
    b2.send_json({"t": "resume", "code": ja["code"], "token": "token-non-valido"})
    assert expect(b2, "error")["code"] == "room_not_found"
    b2.send_json({"t": "resume", "code": jb["code"], "token": jb["token"]})
    state = expect(b2, "state")
    assert state["you"] == "B" and state["phase"] == "battle" and state["placed"]
    assert len(state["my_ships"]) == 5
    assert "token" not in state and "opponent_ships" not in state
    expect(a, "opponent_reconnected")
    # la partita prosegue con la nuova connessione
    shooter = b2 if state["turn"] == "you" else a
    shooter.send_json({"t": "shoot", "r": 9, "c": 9})
    assert expect(b2, "shot_result")["r"] == 9


def test_resume_replaces_old_connection(connect):
    a = connect()
    j = create(a, "ai", 1)
    a2 = connect()
    a2.send_json({"t": "resume", "code": j["code"], "token": j["token"]})
    assert expect(a2, "state")["phase"] == "placement"
    with pytest.raises(WebSocketDisconnect) as e:
        a.receive_json()
    assert e.value.code == 4000


def test_grace_timeout_gives_win(connect, monkeypatch):
    monkeypatch.setattr(config, "GRACE_S", 0.05)
    a, b, *_ = pvp_battle(connect)
    b.close()
    expect(a, "opponent_disconnected")
    over = expect(a, "game_over")
    assert over["winner"] == "you" and over["reason"] == "timeout"


def test_turn_timeout(connect, monkeypatch):
    monkeypatch.setattr(config, "TURN_TIMEOUT_S", 0.05)
    _, _, _, _, first, second = pvp_battle(connect)
    assert expect(first, "game_over")["winner"] == "opp"
    assert expect(second, "game_over")["reason"] == "timeout"


def test_leave_is_resign(connect):
    a, b, *_ = pvp_battle(connect)
    a.send_json({"t": "leave"})
    assert expect(a, "game_over")["winner"] == "opp"
    over = expect(b, "game_over")
    assert over["winner"] == "you" and over["reason"] == "resign"


def test_rate_limit_closes_connection(connect, monkeypatch):
    monkeypatch.setattr(config, "RATE_BURST", 3)
    monkeypatch.setattr(config, "RATE_PER_S", 0.001)
    monkeypatch.setattr(config, "RATE_MAX_VIOLATIONS", 2)
    ws = connect()
    for _ in range(5):
        ws.send_json({"t": "ping"})
    replies = [ws.receive_json() for _ in range(5)]
    assert [m["t"] for m in replies] == ["pong"] * 3 + ["error"] * 2
    assert replies[-1]["code"] == "rate_limited"
    with pytest.raises(WebSocketDisconnect):
        ws.receive_json()


def test_cleanup(connect):
    a = connect()
    create(a)
    assert len(manager.rooms) == 1
    manager.cleanup()
    assert len(manager.rooms) == 1  # attiva, in attesa da poco
    manager.cleanup(now=10**9)
    assert manager.rooms == {}
    a.send_json({"t": "place", "ships": FLEET})
    assert expect(a, "error")["code"] == "room_not_found"


def test_opponent_left_blocks_rematch(connect):
    a, b, *_ = pvp_battle(connect)
    a.send_json({"t": "leave"})
    expect(b, "game_over")
    expect(b, "opponent_left")
    b.send_json({"t": "rematch"})
    assert expect(b, "error")["code"] == "wrong_phase"


def test_disconnect_after_game_over_and_back(connect):
    a, b, ja, jb, *_ = pvp_battle(connect)
    a.send_json({"t": "leave"})  # partita finita, poi B cade e rientra
    expect(b, "game_over")
    a2 = connect()
    a2.send_json({"t": "resume", "code": ja["code"], "token": ja["token"]})
    state = expect(a2, "state")
    assert state["phase"] == "finished" and state["game_over"]["winner"] == "opp"
    b.close()
    expect(a2, "opponent_left")
    b2 = connect()
    b2.send_json({"t": "resume", "code": jb["code"], "token": jb["token"]})
    assert expect(b2, "state")["rematch_sent"] is False
    expect(a2, "opponent_reconnected")
    a2.send_json({"t": "rematch"})
    expect(b2, "rematch_offered")
    b2.send_json({"t": "rematch"})
    expect(a2, "rematch_start")
    assert expect(b2, "phase")["phase"] == "placement"


def test_room_rule_no_touching(connect):
    a, b = connect(), connect()
    a.send_json({"t": "create_room", "nick": "Ada", "mode": "pvp", "adjacent": False})
    ja = expect(a, "room_joined")
    assert ja["adjacent"] is False
    b.send_json({"t": "join_room", "code": ja["code"], "nick": "Bob"})
    assert expect(b, "room_joined")["adjacent"] is False
    # FLEET ha navi su righe alterne: non si toccano
    a.send_json({"t": "place", "ships": FLEET})
    expect(a, "placement_ok")
    touching = [dict(s) for s in FLEET]
    touching[1]["r"] = 1  # la corazzata tocca la portaerei
    b.send_json({"t": "place", "ships": touching})
    assert expect(b, "error")["code"] == "invalid_placement"


def test_room_rule_default_and_ai(connect):
    ws = connect()
    assert create(ws, "ai", 2)["adjacent"] is True
    ws2 = connect()
    ws2.send_json({"t": "create_room", "nick": "Ada", "mode": "ai", "level": 4, "adjacent": False})
    assert expect(ws2, "room_joined")["adjacent"] is False
