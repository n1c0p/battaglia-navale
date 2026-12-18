# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Benchmark dell'IA da terminale.

1. Mosse per vincere: per ogni livello, colpi necessari ad affondare una flotta casuale.
2. Scontri diretti IA vs IA tra livelli consecutivi (percentuale di vittorie).

Uso: python scripts/benchmark_ai.py [-n PARTITE] [--seed SEED]

Lo scopo è mostrare che i livelli sono ordinati per forza: la media dei colpi
deve scendere dal livello 1 al 4 e ogni livello deve battere il precedente in
più della metà degli scontri.
"""

# Annotazioni dei tipi valutate in modo "pigro".
from __future__ import annotations

# Lettura delle opzioni da riga di comando (-n, --seed, --no-adjacent).
import argparse

# Generatore casuale con seme, per risultati ripetibili.
import random

# Media, mediana e deviazione standard dei risultati.
import statistics

# Accesso a `sys.path`, l'elenco delle cartelle dove Python cerca i moduli.
import sys

# Manipolazione dei percorsi dei file.
from pathlib import Path

# Aggiunge in testa a sys.path la cartella `server/` (il genitore di `scripts/`),
# così `import app...` funziona anche lanciando lo script da un'altra cartella.
# `resolve()` dà il percorso assoluto, `parents[1]` sale di due livelli dal file.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Import dopo la modifica di sys.path: `noqa: E402` dice a ruff di non segnalare
# l'import che non sta in cima al file.
# LEVELS = tabella dei livelli, make_ai = costruttore dell'IA.
from app.ai import LEVELS, make_ai  # noqa: E402

# Board = griglia di un giocatore, Game = partita a due, Rules = regole.
from app.game import Board, Game, Rules  # noqa: E402


def moves_to_win(level: int, rng: random.Random, rules: Rules | None = None) -> int:
    """Colpi che l'IA impiega per affondare tutta una flotta piazzata a caso.

    Args:
        level: livello dell'IA da misurare (1-4).
        rng: generatore casuale condiviso (flotta e scelte dell'IA).
        rules: regole della partita; `None` = predefinite.

    Returns:
        Numero di colpi sparati fino all'affondamento dell'ultima nave.
    """
    # Griglia bersaglio con le regole indicate.
    board = Board(rules)
    # Le navi vengono piazzate a caso sulla griglia.
    board.place_random(rng)
    # IA del livello richiesto, con le stesse regole e lo stesso generatore.
    ai = make_ai(level, rules, rng)
    # Contatore dei colpi sparati.
    moves = 0
    # Si continua finché resta almeno una nave a galla.
    while not board.all_sunk:
        # L'IA sceglie dove sparare.
        r, c = ai.choose()
        # Si spara sulla griglia e si ottiene l'esito.
        res = board.shoot(r, c)
        # Si comunica l'esito all'IA; se una nave è stata colpita si passano le
        # sue celle (all'IA servono solo in caso di affondamento), altrimenti None.
        ai.feedback(r, c, res.result, res.ship.cells if res.ship else None)
        # Un colpo in più.
        moves += 1
    # Totale dei colpi necessari.
    return moves


def duel(level_a: int, level_b: int, rng: random.Random, rules: Rules | None = None) -> int:
    """Partita completa IA vs IA con le regole di Game. Ritorna il vincitore (0 = A, 1 = B).

    Args:
        level_a: livello dell'IA del giocatore 0.
        level_b: livello dell'IA del giocatore 1.
        rng: generatore casuale condiviso.
        rules: regole della partita; `None` = predefinite.
    """
    # Nuova partita; il generatore decide anche chi comincia.
    game = Game(rules, rng=rng)
    # Per ciascuno dei due giocatori ...
    for p in (0, 1):
        # ... si crea una griglia di appoggio ...
        board = Board(rules)
        # ... vi si piazzano le navi a caso ...
        board.place_random(rng)
        # ... e si registrano quelle navi nella partita per il giocatore p.
        game.place(p, board.ships)
    # Le due IA: indice 0 = livello A, indice 1 = livello B (stesso indice del giocatore).
    ais = [make_ai(level_a, rules, rng), make_ai(level_b, rules, rng)]
    # Si gioca finché la partita è in fase di battaglia (poi passa a finita).
    while game.phase == "battle":
        # Giocatore di turno.
        p = game.turn
        # La sua IA sceglie la cella.
        r, c = ais[p].choose()
        # Il colpo passa da Game, che applica le regole (turni, vittoria).
        res = game.shoot(p, r, c)
        # Esito alla stessa IA, con le celle della nave se ne è stata colpita una.
        ais[p].feedback(r, c, res.result, res.ship.cells if res.ship else None)
    # Indice del vincitore: 0 = A, 1 = B. Sommando i risultati si contano le
    # vittorie di B.
    return game.winner


def main() -> None:
    """Legge le opzioni, esegue i due benchmark e stampa le tabelle."""
    # Parser delle opzioni; la descrizione è la prima riga della docstring del modulo.
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    # Numero di partite per ogni misura: più partite = stime più precise ma più lente.
    ap.add_argument("-n", type=int, default=500, help="partite per livello (default 500)")
    # Seme del generatore: con lo stesso seme i risultati sono identici.
    ap.add_argument("--seed", type=int, default=42)
    # Flag per vietare le navi a contatto (attiva la deduzione dell'alone nei livelli 2-4).
    ap.add_argument("--no-adjacent", action="store_true", help="navi non a contatto")
    # Legge gli argomenti dalla riga di comando.
    args = ap.parse_args()
    # Unico generatore casuale per tutto il benchmark, inizializzato col seme.
    rng = random.Random(args.seed)
    # Regole: navi adiacenti permesse salvo se è stato passato --no-adjacent.
    rules = Rules(allow_adjacent=not args.no_adjacent)
    # Stampa quale regola di contatto è in uso.
    print(f"Regola: navi a contatto {'vietate' if args.no_adjacent else 'permesse'}")

    # --- Benchmark 1: colpi necessari per vincere ---
    print(f"Mosse per vincere ({args.n} partite per livello)")
    # Intestazione della tabella.
    print("livello  media   ±IC95  mediana  min  max")
    # Per ogni livello (le chiavi di LEVELS: 1, 2, 3, 4) ...
    for level in LEVELS:
        # ... si giocano n partite e si raccolgono i colpi di ciascuna.
        m = [moves_to_win(level, rng, rules) for _ in range(args.n)]
        # Semiampiezza dell'intervallo di confidenza al 95% sulla media:
        # 1.96 * deviazione standard / radice del numero di partite.
        ci = 1.96 * statistics.stdev(m) / len(m) ** 0.5
        # Riga della tabella: livello, media, intervallo, mediana, minimo, massimo,
        # allineati in colonna con le specifiche di formato (`:>7`, `:5.1f`, ...).
        print(
            f"{level:>7}  {statistics.mean(m):5.1f}  {ci:5.1f}  {statistics.median(m):7.1f}"
            f"  {min(m):3}  {max(m):3}"
        )

    # --- Benchmark 2: scontri diretti tra livelli consecutivi ---
    print(f"\nScontri diretti ({args.n} partite, primo di mano casuale)")
    # Tutti i livelli tranne l'ultimo, ognuno sfidato dal successivo.
    for a in list(LEVELS)[:-1]:
        # Livello sfidante, quello superiore.
        b = a + 1
        # `duel` restituisce 1 quando vince B: la somma conta le vittorie di B.
        wins_b = sum(duel(a, b, rng, rules) for _ in range(args.n))
        # Percentuale di vittorie del livello superiore: sopra il 50% è più forte.
        print(f"  livello {b} batte livello {a}: {100 * wins_b / args.n:5.1f}%")


# Esegue main() solo se il file è lanciato come script, non se viene importato.
if __name__ == "__main__":
    main()
