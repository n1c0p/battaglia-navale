# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Benchmark dell'IA da terminale.

1. Mosse per vincere: per ogni livello, colpi necessari ad affondare una flotta casuale.
2. Scontri diretti IA vs IA tra livelli consecutivi (percentuale di vittorie).

Uso: python scripts/benchmark_ai.py [-n PARTITE] [--seed SEED]
"""

from __future__ import annotations

import argparse
import random
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai import LEVELS, make_ai  # noqa: E402
from app.game import Board, Game, Rules  # noqa: E402


def moves_to_win(level: int, rng: random.Random, rules: Rules | None = None) -> int:
    """Colpi che l'IA impiega per affondare tutta una flotta piazzata a caso."""
    board = Board(rules)
    board.place_random(rng)
    ai = make_ai(level, rules, rng)
    moves = 0
    while not board.all_sunk:
        r, c = ai.choose()
        res = board.shoot(r, c)
        ai.feedback(r, c, res.result, res.ship.cells if res.ship else None)
        moves += 1
    return moves


def duel(level_a: int, level_b: int, rng: random.Random, rules: Rules | None = None) -> int:
    """Partita completa IA vs IA con le regole di Game. Ritorna il vincitore (0 = A, 1 = B)."""
    game = Game(rules, rng=rng)
    for p in (0, 1):
        board = Board(rules)
        board.place_random(rng)
        game.place(p, board.ships)
    ais = [make_ai(level_a, rules, rng), make_ai(level_b, rules, rng)]
    while game.phase == "battle":
        p = game.turn
        r, c = ais[p].choose()
        res = game.shoot(p, r, c)
        ais[p].feedback(r, c, res.result, res.ship.cells if res.ship else None)
    return game.winner


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("-n", type=int, default=500, help="partite per livello (default 500)")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-adjacent", action="store_true", help="navi non a contatto")
    args = ap.parse_args()
    rng = random.Random(args.seed)
    rules = Rules(allow_adjacent=not args.no_adjacent)
    print(f"Regola: navi a contatto {'vietate' if args.no_adjacent else 'permesse'}")

    print(f"Mosse per vincere ({args.n} partite per livello)")
    print("livello  media   ±IC95  mediana  min  max")
    for level in LEVELS:
        m = [moves_to_win(level, rng, rules) for _ in range(args.n)]
        ci = 1.96 * statistics.stdev(m) / len(m) ** 0.5
        print(
            f"{level:>7}  {statistics.mean(m):5.1f}  {ci:5.1f}  {statistics.median(m):7.1f}"
            f"  {min(m):3}  {max(m):3}"
        )

    print(f"\nScontri diretti ({args.n} partite, primo di mano casuale)")
    for a in list(LEVELS)[:-1]:
        b = a + 1
        wins_b = sum(duel(a, b, rng, rules) for _ in range(args.n))
        print(f"  livello {b} batte livello {a}: {100 * wins_b / args.n:5.1f}%")


if __name__ == "__main__":
    main()
