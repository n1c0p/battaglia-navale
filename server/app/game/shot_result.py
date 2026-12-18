# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Esito di un colpo."""

# Annotazioni di tipo valutate in modo pigro (vedi types.py).
from __future__ import annotations

# `dataclass` genera costruttore e confronto senza scriverli a mano.
from dataclasses import dataclass

# La nave affondata viene allegata all'esito.
from app.game.ship import Ship

# Tipo che ammette solo "miss", "hit" o "sunk".
from app.game.types import ShotOutcome


# Immutabile: l'esito di un colpo è un fatto avvenuto e non deve essere modificato dopo.
@dataclass(frozen=True)
class ShotResult:
    """Risultato restituito da `Board.shoot` e `Game.shoot`.

    Attributes:
        result: "miss" (acqua), "hit" (colpito) o "sunk" (colpito e affondato).
        ship: la nave affondata, presente solo quando `result` è "sunk".
    """

    # Esito del colpo.
    result: ShotOutcome
    # La nave viene rivelata solo se affondata: così il server può mostrarla per intero
    # all'avversario senza svelare le navi ancora a galla.
    ship: Ship | None = None  # valorizzata solo se result == "sunk"
