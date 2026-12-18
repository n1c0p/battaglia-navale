# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Regole configurabili di una partita."""

# Annotazioni di tipo valutate in modo pigro (vedi types.py).
from __future__ import annotations

# `dataclass` genera in automatico costruttore, confronto e rappresentazione testuale.
from dataclasses import dataclass


# `frozen=True` rende l'oggetto immutabile: una volta creata la partita le regole non
# possono cambiare a metà gioco, e lo stesso oggetto può essere condiviso in sicurezza tra
# le due board e la partita.
@dataclass(frozen=True)
class Rules:
    """Parametri della partita. I valori predefiniti sono le regole classiche.

    Attributes:
        size: lato della griglia quadrata (10 = griglia 10x10, righe e colonne da 0 a 9).
        fleet: lunghezze delle navi della flotta, una voce per nave.
        allow_adjacent: se False le navi non possono toccarsi, nemmeno in diagonale.
        extra_turn_on_hit: se True chi colpisce (o affonda) spara di nuovo.
    """

    # Lato della griglia: 10 significa 10 righe x 10 colonne.
    size: int = 10
    # Flotta classica: una portaerei (5), una corazzata (4), due navi da 3 e una da 2.
    # È una tupla e non una lista perché la dataclass è immutabile (e le liste non
    # sarebbero ammesse come valore predefinito).
    fleet: tuple[int, ...] = (5, 4, 3, 3, 2)
    # Di default le navi possono toccarsi; non possono comunque mai sovrapporsi.
    allow_adjacent: bool = True
    # Di default il turno passa all'avversario dopo ogni colpo, anche se va a segno.
    extra_turn_on_hit: bool = False
