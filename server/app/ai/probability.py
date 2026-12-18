# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 4 (esperto): mappa di probabilità.

Per ogni nave ancora a galla si provano tutte le posizioni in cui potrebbe
trovarsi (orizzontali e verticali) compatibili con ciò che si sa. Ogni cella
riceve un punteggio pari al numero di posizioni che la coprono: più è alto,
più è probabile che lì ci sia una nave. Si spara sulla cella col punteggio
massimo (a parità, a caso).
"""

# Annotazioni dei tipi valutate in modo "pigro".
from __future__ import annotations

# Counter: dizionario con valore predefinito 0, comodo per sommare punteggi.
from collections import Counter

# Classe base con lo stato comune (non serve la logica hunt/target del livello 2).
from app.ai.base import AI

# Cell = tupla (riga, colonna).
from app.game import Cell


class ProbabilityAI(AI):
    """Livello 4 (esperto): mappa di probabilità sui posizionamenti ancora possibili."""

    # Sfrutta la regola "navi non a contatto": l'alone attorno alle navi affondate
    # è acqua certa (vedi `AI.feedback`), quindi meno posizionamenti possibili.
    USES_NO_TOUCH_RULE = True

    # Moltiplicatore per ogni colpo aperto coperto da un posizionamento.
    # Una posizione che spiega un colpo già a segno è molto più probabile di una
    # qualunque: con 50 (e 50*50 = 2500 per due colpi) la nave colpita viene
    # inseguita subito invece di cercarne altre.
    HIT_WEIGHT = 50

    def choose(self) -> Cell:
        """Costruisce la mappa di probabilità e spara sulla cella migliore.

        Returns:
            La cella `(riga, colonna)` col punteggio massimo; a parità di
            punteggio una a caso tra le migliori.
        """
        # Lato della griglia.
        n = self.rules.size
        # Celle dove nessuna nave a galla può trovarsi: acqua nota e navi già affondate.
        blocked = self.misses | self.sunk
        # Punteggio di ogni cella, parte da 0 per tutte.
        scores: Counter[Cell] = Counter()
        # Per ogni lunghezza di nave e quante navi di quella lunghezza restano ...
        for size, count in self.remaining.items():
            # ... saltando le lunghezze già tutte affondate.
            if not count:
                continue
            # Si provano entrambi gli orientamenti: orizzontale (True) e verticale (False).
            for horizontal in (True, False):
                # Righe di partenza possibili: tutte se la nave è orizzontale;
                # se è verticale solo quelle da cui la nave non esce dal fondo
                # della griglia (n - size + 1 righe).
                for r in range(n - (0 if horizontal else size - 1)):
                    # Colonne di partenza: per la nave orizzontale solo quelle da
                    # cui non esce dal bordo destro; per quella verticale tutte.
                    for c in range(n - (size - 1 if horizontal else 0)):
                        # Celle occupate dalla nave in questa posizione: si avanza
                        # di `i` lungo la colonna (orizzontale) o lungo la riga
                        # (verticale), per `size` celle.
                        cells = [(r, c + i) if horizontal else (r + i, c) for i in range(size)]
                        # Se anche una sola cella è acqua o nave affondata, la
                        # posizione è impossibile e si scarta.
                        if any(cell in blocked for cell in cells):
                            continue
                        # Quanti colpi aperti (a segno, nave non affondata) cadono
                        # dentro questa posizione: True vale 1, False vale 0.
                        covered = sum(cell in self.open_hits for cell in cells)
                        # Se c'è una nave colpita da finire, contano solo le
                        # posizioni che la spiegano: le altre si ignorano per non
                        # distrarre l'IA verso navi nuove.
                        if self.open_hits and not covered:
                            continue  # in caccia a una nave colpita: solo posizionamenti utili
                        # Peso della posizione: moltiplicato per quante navi di
                        # questa lunghezza restano (più navi = più probabile) e
                        # per HIT_WEIGHT elevato al numero di colpi coperti
                        # (HIT_WEIGHT**0 = 1 se non ne copre nessuno).
                        weight = count * (self.HIT_WEIGHT**covered)
                        # Il peso si aggiunge a ogni cella della posizione ...
                        for cell in cells:
                            # ... ma solo alle celle ancora da sparare: quelle già
                            # colpite non sono candidate al prossimo tiro.
                            if cell in self.unshot:
                                scores[cell] += weight
        # Nessuna cella ha punteggio: succede solo con uno stato incoerente.
        # In quel caso si spara a caso come il livello 1, per non bloccarsi.
        if not scores:  # stato incoerente (es. affondamento senza celle): ripiega
            return super().choose()
        # Punteggio più alto raggiunto da una cella.
        best = max(scores.values())
        # Tutte le celle con quel punteggio, ordinate (scelta riproducibile col
        # seme), e tra queste una a caso: così l'IA non è prevedibile.
        return self.rng.choice(sorted(cell for cell, s in scores.items() if s == best))
