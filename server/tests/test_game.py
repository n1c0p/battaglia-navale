# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
import random

import pytest

from app.game import Board, Game, GameError, Rules, Ship


def fleet() -> list[Ship]:
    """Flotta legale, navi orizzontali sulle righe 0,2,4,6,8."""
    return [Ship(size, 2 * i, 0, True) for i, size in enumerate((5, 4, 3, 3, 2))]


def test_ship_cells():
    assert Ship(3, 1, 2, True).cells == [(1, 2), (1, 3), (1, 4)]
    assert Ship(2, 1, 2, False).cells == [(1, 2), (2, 2)]


def test_place_fleet_ok():
    b = Board()
    b.place_fleet(fleet())
    assert len(b.ships) == 5


@pytest.mark.parametrize(
    "bad",
    [
        Ship(5, 0, 6, True),  # esce a destra
        Ship(5, 6, 0, False),  # esce in basso
        Ship(5, -1, 0, True),  # coordinate negative
        Ship(5, 2, 0, False),  # si sovrappone alla nave da 4 in riga 2
    ],
)
def test_place_fleet_invalid_position(bad):
    ships = fleet()
    ships[0] = bad
    b = Board()
    with pytest.raises(GameError) as e:
        b.place_fleet(ships)
    assert e.value.code == "invalid_placement"
    assert b.ships == []


def test_place_fleet_wrong_composition():
    for ships in (
        fleet()[:4],
        fleet() + [Ship(2, 9, 5, True)],
        [Ship(4, 0, 0, True)] + fleet()[1:],
    ):
        with pytest.raises(GameError, match="flotta"):
            Board().place_fleet(ships)


def test_adjacency_rule():
    touching = fleet()
    touching[1] = Ship(4, 1, 0, True)  # tocca la nave da 5 in riga 0
    Board(Rules(allow_adjacent=True)).place_fleet(touching)
    with pytest.raises(GameError):
        Board(Rules(allow_adjacent=False)).place_fleet(touching)
    diagonal = fleet()
    diagonal[1] = Ship(4, 1, 5, True)  # tocca solo in diagonale (0,4)-(1,5)
    with pytest.raises(GameError):
        Board(Rules(allow_adjacent=False)).place_fleet(diagonal)


@pytest.mark.parametrize("allow_adjacent", [True, False])
def test_place_random_is_legal(allow_adjacent):
    rules = Rules(allow_adjacent=allow_adjacent)
    for seed in range(200):
        b = Board(rules)
        b.place_random(random.Random(seed))
        # rivalida da zero
        Board(rules).place_fleet(b.ships)


def test_shoot_results_and_errors():
    b = Board()
    b.place_fleet(fleet())
    assert b.shoot(9, 9).result == "miss"
    assert b.shoot(8, 0).result == "hit"
    res = b.shoot(8, 1)
    assert res.result == "sunk" and res.ship.size == 2
    with pytest.raises(GameError) as e:
        b.shoot(8, 0)
    assert e.value.code == "already_shot"
    with pytest.raises(GameError) as e:
        b.shoot(10, 0)
    assert e.value.code == "bad_message"
    assert not b.all_sunk


def _ready_game(rules=None) -> Game:
    g = Game(rules, random.Random(1))
    g.place(0, fleet())
    assert g.phase == "placement"
    g.place(1, fleet())
    assert g.phase == "battle"
    return g


def test_game_phases_and_turns():
    g = Game(rng=random.Random(0))
    with pytest.raises(GameError, match="wrong_phase"):
        g.shoot(0, 0, 0)
    g = _ready_game()
    first = g.turn
    with pytest.raises(GameError) as e:
        g.shoot(1 - first, 0, 0)
    assert e.value.code == "not_your_turn"
    g.shoot(first, 0, 0)  # colpo a segno: il turno passa comunque
    assert g.turn == 1 - first
    with pytest.raises(GameError, match="wrong_phase"):
        g.place(0, fleet())


def test_already_shot_keeps_turn():
    g = _ready_game()
    p = g.turn
    g.shoot(p, 9, 9)
    g.shoot(1 - p, 9, 9)
    with pytest.raises(GameError):
        g.shoot(p, 9, 9)
    assert g.turn == p


def test_extra_turn_on_hit():
    g = _ready_game(Rules(extra_turn_on_hit=True))
    p = g.turn
    g.shoot(p, 0, 0)
    assert g.turn == p
    g.shoot(p, 9, 9)
    assert g.turn == 1 - p


def test_first_player_is_random():
    starts = set()
    for seed in range(20):
        g = Game(rng=random.Random(seed))
        g.place(0, fleet())
        g.place(1, fleet())
        starts.add(g.turn)
    assert starts == {0, 1}


def test_full_game_until_all_sunk():
    g = _ready_game()
    targets = [cell for s in fleet() for cell in s.cells]
    misses = iter((r, c) for r in (1, 3, 5, 7, 9) for c in range(10))
    winner = g.turn
    while g.phase == "battle":
        if g.turn == winner:
            g.shoot(winner, *targets.pop())
        else:
            g.shoot(g.turn, *next(misses))
    assert g.phase == "finished" and g.winner == winner
    assert g.boards[1 - winner].all_sunk
    with pytest.raises(GameError, match="wrong_phase"):
        g.shoot(1 - winner, 0, 0)


def test_resign():
    g = _ready_game()
    g.resign(0)
    assert g.phase == "finished" and g.winner == 1
