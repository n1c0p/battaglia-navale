# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 2 (medio): caccia e bersaglio.

La strategia alterna due modalità:

- caccia (hunt): nessuna nave colpita da inseguire, si spara a caso;
- bersaglio (target): c'è almeno un colpo a segno su una nave non affondata,
  si spara sulle celle vicine finché la nave non affonda.
"""

# Annotazioni dei tipi valutate in modo "pigro".
from __future__ import annotations

# Classe base con lo stato comune e il tiro casuale del livello 1.
from app.ai.base import AI

# Cell = tupla (riga, colonna).
from app.game import Cell

# Le quattro direzioni ortogonali come spostamento (riga, colonna):
# destra, giù, sinistra, su. Le navi sono dritte, quindi le diagonali non servono.
DIRS = ((0, 1), (1, 0), (0, -1), (-1, 0))


class HuntTargetAI(AI):
    """Livello 2 (medio): caccia casuale; dopo un colpo spara sulle adiacenti,
    dopo il secondo colpo allineato segue la direzione."""

    # Questo livello sfrutta la regola "navi non a contatto": attorno a una nave
    # affondata considera tutto acqua (vedi `AI.feedback`).
    USES_NO_TOUCH_RULE = True

    def choose(self) -> Cell:
        """Sceglie la prossima cella: bersaglio se c'è una nave da finire, altrimenti caccia.

        Returns:
            La cella `(riga, colonna)` su cui sparare.
        """
        # Calcola le celle candidate attorno ai colpi aperti.
        target = self._target_cells()
        # Se ce ne sono, siamo in modalità bersaglio.
        if target:
            # Ne sceglie una a caso; `sorted` rende la scelta riproducibile
            # a parità di seme del generatore.
            return self.rng.choice(sorted(target))
        # Nessuna nave da finire: modalità caccia.
        return self._hunt()

    def _hunt(self) -> Cell:
        """Modalità caccia: tiro casuale come il livello 1.

        È un metodo separato apposta perché il livello 3 (`ParityAI`) lo
        ridefinisce per cacciare solo su metà delle celle.
        """
        # Riusa la scelta casuale della classe base `AI`.
        return super().choose()

    def _target_cells(self) -> set[Cell]:
        """Celle candidate in modalità bersaglio.

        Returns:
            Se due colpi aperti sono allineati, le celle che prolungano la linea;
            altrimenti tutte le celle non sparate vicine a un colpo aperto;
            insieme vuoto se non ci sono colpi aperti.
        """
        # Celle che proseguono una linea di colpi allineati.
        line: set[Cell] = set()
        # Per ogni colpo aperto ...
        for r, c in self.open_hits:
            # ... e per ogni direzione ...
            for dr, dc in DIRS:
                # ... si controlla se anche la cella vicina in quella direzione
                # è un colpo aperto; se no, questa direzione non forma una linea.
                if (r + dr, c + dc) not in self.open_hits:
                    continue
                # due colpi allineati: prosegui oltre l'estremo opposto
                # La cella dalla parte opposta (r - dr, c - dc) allunga la linea.
                # Poiché il ciclo visita entrambi i colpi della coppia, vengono
                # considerate entrambe le estremità della linea.
                end = (r - dr, c - dc)
                # La si aggiunge solo se non è ancora stata sparata
                # (fuori griglia o già colpita non è in `unshot`).
                if end in self.unshot:
                    line.add(end)
        # Se esiste almeno un prolungamento valido, si spara solo lì: la nave è
        # quasi certamente orientata lungo quella linea.
        if line:
            return line
        # Altrimenti (un solo colpo, oppure linea bloccata ai due capi) si
        # provano tutte le celle adiacenti ai colpi aperti ancora da sparare.
        return {
            # La cella vicina ...
            (r + dr, c + dc)
            # ... di ogni colpo aperto ...
            for r, c in self.open_hits
            # ... in ognuna delle quattro direzioni ...
            for dr, dc in DIRS
            # ... purché non sia già stata sparata o dedotta come acqua.
            if (r + dr, c + dc) in self.unshot
        }
