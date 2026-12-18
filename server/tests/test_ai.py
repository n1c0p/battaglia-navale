# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
import random
import statistics

import pytest

from app.ai import LEVELS, make_ai
from app.game import Board, Ship
from scripts.benchmark_ai import duel, moves_to_win


@pytest.mark.parametrize("level", LEVELS)
def test_never_repeats_and_always_finishes(level):
    rng = random.Random(level)
    for _ in range(20):
        board = Board()
        board.place_random(rng)
        ai = make_ai(level, rng=rng)
        seen = set()
        while not board.all_sunk:
            cell = ai.choose()
            assert cell not in seen and board.in_bounds(*cell)
            seen.add(cell)
            res = board.shoot(*cell)  # solleverebbe already_shot / bad_message
            ai.feedback(*cell, res.result, res.ship.cells if res.ship else None)
        assert len(seen) <= 100


@pytest.mark.parametrize("level", [2, 3, 4])
def test_targets_neighbours_after_hit(level):
    ai = make_ai(level, rng=random.Random(0))
    ai.feedback(5, 5, "hit")
    assert ai.choose() in {(4, 5), (6, 5), (5, 4), (5, 6)}


@pytest.mark.parametrize("level", [2, 3, 4])
def test_follows_direction_after_two_hits(level):
    ai = make_ai(level, rng=random.Random(0))
    ai.feedback(5, 5, "hit")
    ai.feedback(5, 6, "hit")
    assert ai.choose() in {(5, 4), (5, 7)}
    ai.feedback(5, 7, "miss")
    assert ai.choose() == (5, 4)


@pytest.mark.parametrize("level", [2, 3, 4])
def test_back_to_hunt_after_sunk(level):
    ai = make_ai(level, rng=random.Random(0))
    ai.feedback(0, 0, "hit")
    ai.feedback(0, 1, "sunk", [(0, 0), (0, 1)])
    assert not ai.open_hits and ai.remaining[2] == 0
    ai.choose()  # nessun errore in caccia


def test_parity_hunt():
    ai = make_ai(3, rng=random.Random(0))
    for _ in range(30):
        r, c = ai.choose()
        assert (r + c) % 2 == 0
        ai.feedback(r, c, "miss")


def test_probability_prefers_centre_on_empty_board():
    r, c = make_ai(4, rng=random.Random(0)).choose()
    assert 3 <= r <= 6 and 3 <= c <= 6


def test_ai_places_own_fleet_legally():
    board = Board()
    board.place_random(random.Random(7))
    Board().place_fleet([Ship(s.size, s.r, s.c, s.horizontal) for s in board.ships])


def test_levels_are_ordered_by_strength():
    """Ogni livello impiega in media meno mosse del precedente e lo batte negli scontri."""
    rng = random.Random(123)
    n = 150
    means = [statistics.mean(moves_to_win(lv, rng) for _ in range(n)) for lv in LEVELS]
    assert means == sorted(means, reverse=True), means
    assert means[0] > 85 and means[-1] < 52, means
    for a in (1, 2, 3):
        wins = sum(duel(a, a + 1, rng) for _ in range(n))
        assert wins > 0.55 * n, (a, wins)


@pytest.mark.parametrize("level", LEVELS)
def test_no_touch_rule_full_games(level):
    """Con navi non a contatto: partite complete legali; i livelli 2-4 evitano l'alone."""
    from app.game import Rules

    rules = Rules(allow_adjacent=False)
    rng = random.Random(level)
    for _ in range(10):
        board = Board(rules)
        board.place_random(rng)
        ai = make_ai(level, rules, rng)
        while not board.all_sunk:
            cell = ai.choose()
            res = board.shoot(*cell)
            ai.feedback(*cell, res.result, res.ship.cells if res.ship else None)
            if res.result == "sunk" and level > 1:
                assert not any(
                    (r + dr, c + dc) in ai.unshot
                    for r, c in res.ship.cells
                    for dr in (-1, 0, 1)
                    for dc in (-1, 0, 1)
                )
