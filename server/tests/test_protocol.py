# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
import json

import pytest
from pydantic import ValidationError

from app.protocol import CreateRoom, JoinRoom, Place, Shoot, parse


def p(obj) -> object:
    return parse(json.dumps(obj))


def test_valid_messages():
    assert isinstance(p({"t": "create_room", "nick": "Ada", "mode": "ai", "level": 3}), CreateRoom)
    assert p({"t": "join_room", "code": "abcde", "nick": "Bob"}) == JoinRoom(
        t="join_room", code="ABCDE", nick="Bob"
    )
    msg = p({"t": "place", "ships": [{"size": 2, "r": 0, "c": 0, "horizontal": True}]})
    assert isinstance(msg, Place) and msg.ships[0].size == 2
    assert p({"t": "shoot", "r": 3, "c": 4}) == Shoot(t="shoot", r=3, c=4)
    for t in ("rematch", "leave", "ping"):
        assert p({"t": t}).t == t


def test_nick_is_cleaned():
    msg = p({"t": "create_room", "nick": "  A\x00d\u200ba\n ", "mode": "pvp"})
    assert msg.nick == "Ada"


@pytest.mark.parametrize(
    "bad",
    [
        "not json",
        "[]",
        {"t": "unknown"},
        {"nick": "x"},
        {"t": "create_room", "nick": "", "mode": "pvp"},
        {"t": "create_room", "nick": "\x01\x02", "mode": "pvp"},
        {"t": "create_room", "nick": "x" * 21, "mode": "pvp"},
        {"t": "create_room", "nick": "x", "mode": "ai"},  # manca level
        {"t": "create_room", "nick": "x", "mode": "ai", "level": 5},
        {"t": "create_room", "nick": "x", "mode": "solo"},
        {"t": "join_room", "code": "AB", "nick": "x"},
        {"t": "join_room", "code": "AB<>!", "nick": "x"},
        {"t": "shoot", "r": -1, "c": 0},
        {"t": "shoot", "r": 0},
        {"t": "shoot", "r": 0, "c": 0, "extra": 1},
        {"t": "place", "ships": [{"size": 2, "r": 0, "c": 0}] * 11},
        {"t": "resume", "code": "ABCDE", "token": "x" * 65},
    ],
)
def test_invalid_messages(bad):
    with pytest.raises(ValidationError):
        parse(bad if isinstance(bad, str) else json.dumps(bad))
