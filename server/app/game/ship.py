# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Nave sulla griglia."""

# Annotazioni di tipo valutate in modo pigro (vedi types.py).
from __future__ import annotations

# `field` serve a dare un valore predefinito "mutabile" (un set nuovo per ogni nave).
from dataclasses import dataclass, field

# Alias di tipo per una cella (riga, colonna).
from app.game.types import Cell


# Dataclass non frozen: l'insieme `hits` cambia durante la partita man mano che la nave
# viene colpita.
@dataclass
class Ship:
    """Una nave: posizione, orientamento e celle già colpite.

    La nave è descritta dalla sua cella di partenza (quella più in alto a sinistra) e da
    un orientamento; da qui si ricavano tutte le celle che occupa.

    Attributes:
        size: lunghezza della nave in celle.
        r: riga della cella iniziale (0-9 su griglia 10x10).
        c: colonna della cella iniziale (0-9 su griglia 10x10).
        horizontal: True = si estende verso destra, False = verso il basso.
        hits: celle della nave già colpite dall'avversario.
    """

    # Lunghezza della nave (numero di celle occupate).
    size: int
    # Riga della prima cella.
    r: int
    # Colonna della prima cella.
    c: int
    # Orientamento: le navi sono solo orizzontali o verticali, mai in diagonale.
    horizontal: bool
    # Celle colpite. `default_factory=set` crea un set nuovo per ogni nave: un semplice
    # `= set()` sarebbe condiviso da tutte le istanze (e dataclass lo vieta).
    hits: set[Cell] = field(default_factory=set)

    # `@property` permette di leggere `ship.cells` come un attributo, ma il valore viene
    # ricalcolato ogni volta dalla posizione: non serve tenerlo sincronizzato.
    @property
    def cells(self) -> list[Cell]:
        """Restituisce l'elenco delle celle occupate, dalla prima all'ultima."""
        # Nave orizzontale: stessa riga, colonne consecutive a partire da `c`.
        if self.horizontal:
            return [(self.r, self.c + i) for i in range(self.size)]
        # Nave verticale: stessa colonna, righe consecutive a partire da `r`.
        return [(self.r + i, self.c) for i in range(self.size)]

    @property
    def sunk(self) -> bool:
        """True se la nave è affondata, cioè se tutte le sue celle sono state colpite."""
        # `hits` è un set, quindi un colpo ripetuto sulla stessa cella non conterebbe due
        # volte: la nave è affondata quando le celle colpite sono tante quante la sua
        # lunghezza.
        return len(self.hits) == self.size

    def to_dict(self) -> dict:
        """Rappresentazione della nave come dizionario, nel formato del protocollo.

        Non include `hits`: è lo stesso formato con cui il client invia la flotta e con
        cui il server comunica la nave affondata.
        """
        # Solo i dati di posizione, pronti per essere serializzati in JSON.
        return {"size": self.size, "r": self.r, "c": self.c, "horizontal": self.horizontal}
