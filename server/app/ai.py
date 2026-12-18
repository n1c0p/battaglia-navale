# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""IA di Battaglia Navale, livelli 1-4. Python puro, nessuna dipendenza web.

Interfaccia: `choose() -> (r, c)` e `feedback(r, c, result, sunk_cells)`.
"""

from __future__ import annotations

import random
from collections import Counter

from app.game import Cell, Rules, ShotOutcome

DIRS = ((0, 1), (1, 0), (0, -1), (-1, 0))


class AI:
    """Livello 1 (facile): cella casuale non ancora sparata. Base degli altri livelli."""

    # Se le navi non possono toccarsi, le celle attorno a una nave affondata sono acqua
    # certa: i livelli 2-4 lo sanno e non ci sparano.
    USES_NO_TOUCH_RULE = False

    def __init__(self, rules: Rules | None = None, rng: random.Random | None = None):
        self.rules = rules or Rules()
        self.rng = rng or random.Random()
        n = self.rules.size
        self.unshot: set[Cell] = {(r, c) for r in range(n) for c in range(n)}
        self.misses: set[Cell] = set()
        self.open_hits: set[Cell] = set()  # colpi a segno su navi non ancora affondate
        self.sunk: set[Cell] = set()
        self.remaining = Counter(self.rules.fleet)

    def choose(self) -> Cell:
        return self.rng.choice(sorted(self.unshot))

    def feedback(
        self, r: int, c: int, result: ShotOutcome, sunk_cells: list[Cell] | None = None
    ) -> None:
        """`sunk_cells`: celle della nave affondata (il server le conosce e le comunica)."""
        self.unshot.discard((r, c))
        if result == "miss":
            self.misses.add((r, c))
        elif result == "hit":
            self.open_hits.add((r, c))
        else:
            cells = set(sunk_cells or [(r, c)])
            self.open_hits -= cells
            self.sunk |= cells
            if self.USES_NO_TOUCH_RULE and not self.rules.allow_adjacent:
                halo = {
                    (r + dr, c + dc) for r, c in cells for dr in (-1, 0, 1) for dc in (-1, 0, 1)
                } - cells
                self.misses |= halo & self.unshot
                self.unshot -= halo
            size = len(cells)
            if self.remaining[size]:
                self.remaining[size] -= 1


class HuntTargetAI(AI):
    """Livello 2 (medio): caccia casuale; dopo un colpo spara sulle adiacenti,
    dopo il secondo colpo allineato segue la direzione."""

    USES_NO_TOUCH_RULE = True

    def choose(self) -> Cell:
        target = self._target_cells()
        if target:
            return self.rng.choice(sorted(target))
        return self._hunt()

    def _hunt(self) -> Cell:
        return super().choose()

    def _target_cells(self) -> set[Cell]:
        line: set[Cell] = set()
        for r, c in self.open_hits:
            for dr, dc in DIRS:
                if (r + dr, c + dc) not in self.open_hits:
                    continue
                # due colpi allineati: prosegui oltre l'estremo opposto
                end = (r - dr, c - dc)
                if end in self.unshot:
                    line.add(end)
        if line:
            return line
        return {
            (r + dr, c + dc)
            for r, c in self.open_hits
            for dr, dc in DIRS
            if (r + dr, c + dc) in self.unshot
        }


class ParityAI(HuntTargetAI):
    """Livello 3 (difficile): hunt/target con parità a scacchiera in caccia."""

    def _hunt(self) -> Cell:
        # ponytail: parità 2 fissa; usare la nave minima rimasta se serve più forza
        even = sorted(cell for cell in self.unshot if (cell[0] + cell[1]) % 2 == 0)
        return self.rng.choice(even) if even else super()._hunt()


class ProbabilityAI(AI):
    """Livello 4 (esperto): mappa di probabilità sui posizionamenti ancora possibili."""

    USES_NO_TOUCH_RULE = True

    HIT_WEIGHT = 50

    def choose(self) -> Cell:
        n = self.rules.size
        blocked = self.misses | self.sunk
        scores: Counter[Cell] = Counter()
        for size, count in self.remaining.items():
            if not count:
                continue
            for horizontal in (True, False):
                for r in range(n - (0 if horizontal else size - 1)):
                    for c in range(n - (size - 1 if horizontal else 0)):
                        cells = [(r, c + i) if horizontal else (r + i, c) for i in range(size)]
                        if any(cell in blocked for cell in cells):
                            continue
                        covered = sum(cell in self.open_hits for cell in cells)
                        if self.open_hits and not covered:
                            continue  # in caccia a una nave colpita: solo posizionamenti utili
                        weight = count * (self.HIT_WEIGHT**covered)
                        for cell in cells:
                            if cell in self.unshot:
                                scores[cell] += weight
        if not scores:  # stato incoerente (es. affondamento senza celle): ripiega
            return super().choose()
        best = max(scores.values())
        return self.rng.choice(sorted(cell for cell, s in scores.items() if s == best))


LEVELS: dict[int, type[AI]] = {1: AI, 2: HuntTargetAI, 3: ParityAI, 4: ProbabilityAI}


def make_ai(level: int, rules: Rules | None = None, rng: random.Random | None = None) -> AI:
    return LEVELS[level](rules, rng)
