# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 3 (difficile): caccia e bersaglio con parità a scacchiera.

Idea: si colora la griglia come una scacchiera. Ogni nave lunga almeno 2
occupa celle consecutive, quindi copre per forza almeno una cella di ciascun
colore. In caccia basta allora sparare su un solo colore (metà delle celle)
per essere sicuri di trovare prima o poi ogni nave: si dimezzano i tiri a vuoto.
"""

# Annotazioni dei tipi valutate in modo "pigro".
from __future__ import annotations

# Si eredita tutto dal livello 2 (modalità bersaglio compresa).
from app.ai.hunt_target import HuntTargetAI

# Cell = tupla (riga, colonna).
from app.game import Cell


class ParityAI(HuntTargetAI):
    """Livello 3 (difficile): hunt/target con parità a scacchiera in caccia.

    Cambia solo la modalità caccia (`_hunt`); la modalità bersaglio è quella
    del livello 2.
    """

    def _hunt(self) -> Cell:
        """Caccia sulle sole celle "pari" della scacchiera.

        Returns:
            Una cella casuale non sparata con riga + colonna pari; se non ne
            restano, una cella casuale qualunque.
        """
        # ponytail: parità 2 fissa; usare la nave minima rimasta se serve più forza
        # Celle non sparate di un solo colore: quelle con (riga + colonna) pari.
        # Si ordinano per rendere la scelta casuale riproducibile con lo stesso seme.
        even = sorted(cell for cell in self.unshot if (cell[0] + cell[1]) % 2 == 0)
        # Se ci sono celle pari si sceglie a caso tra quelle; quando sono finite
        # (caso raro, es. regole insolite) si ripiega sulla caccia del livello 2.
        return self.rng.choice(even) if even else super()._hunt()
