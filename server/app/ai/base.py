# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Livello 1 (facile) e base comune di tutte le IA.

Interfaccia: `choose() -> (r, c)` e `feedback(r, c, result, sunk_cells)`.

- `choose()` decide la prossima cella da colpire, come coppia (riga, colonna).
- `feedback(...)` viene chiamato dal server dopo ogni colpo con l'esito
  ("miss" = acqua, "hit" = colpito, altrimenti affondato) e aggiorna ciò che
  l'IA sa del campo avversario.

La classe `AI` tiene traccia dello stato comune (celle non sparate, acqua,
colpi aperti, navi affondate, navi rimaste); i livelli superiori ereditano
questo stato e cambiano solo il modo di scegliere la cella.
"""

# Annotazioni dei tipi valutate in modo "pigro": consente `Rules | None` ecc.
from __future__ import annotations

# Generatore di numeri casuali usato per scegliere le celle.
import random

# Counter è un dizionario che conta: qui serve a contare quante navi di ogni
# lunghezza restano ancora da affondare.
from collections import Counter

# Cell = tupla (riga, colonna); Rules = regole della partita;
# ShotOutcome = tipo dell'esito di un colpo ("miss", "hit", affondato).
from app.game import Cell, Rules, ShotOutcome


class AI:
    """Livello 1 (facile): cella casuale non ancora sparata. Base degli altri livelli.

    Attributi di stato (aggiornati da `feedback`):
        rules: regole della partita in corso.
        rng: generatore casuale dell'IA.
        unshot: celle su cui non si è ancora sparato (né dedotte come acqua).
        misses: celle note come acqua (colpi a vuoto o acqua dedotta).
        open_hits: colpi a segno su navi non ancora affondate.
        sunk: celle appartenenti a navi già affondate.
        remaining: quante navi restano per ogni lunghezza.
    """

    # Se le navi non possono toccarsi, le celle attorno a una nave affondata sono acqua
    # certa: i livelli 2-4 lo sanno e non ci sparano.
    # Il livello 1 lascia False (gioca "ingenuo"); le sottoclassi lo mettono a True.
    USES_NO_TOUCH_RULE = False

    def __init__(self, rules: Rules | None = None, rng: random.Random | None = None):
        """Prepara lo stato iniziale: nessun colpo sparato, flotta intera.

        Args:
            rules: regole della partita; se `None` si usano quelle predefinite.
            rng: generatore casuale; se `None` se ne crea uno nuovo non riproducibile.
        """
        # Usa le regole ricevute oppure, se mancano, le regole predefinite.
        self.rules = rules or Rules()
        # Usa il generatore ricevuto (es. con seme fisso nei test) oppure uno nuovo.
        self.rng = rng or random.Random()
        # Lato della griglia quadrata (es. 10 per una griglia 10x10).
        n = self.rules.size
        # All'inizio nessuna cella è stata colpita: l'insieme contiene tutte le
        # coppie (riga, colonna) della griglia.
        self.unshot: set[Cell] = {(r, c) for r in range(n) for c in range(n)}
        # Celle note come acqua: vuoto all'inizio.
        self.misses: set[Cell] = set()
        # Celle colpite di navi ancora a galla: sono gli indizi su cui insistere.
        self.open_hits: set[Cell] = set()  # colpi a segno su navi non ancora affondate
        # Celle di navi già affondate: non servono più per cercare altre navi.
        self.sunk: set[Cell] = set()
        # Conta le navi per lunghezza a partire dalla flotta delle regole,
        # es. [5, 4, 3, 3, 2] diventa {5: 1, 4: 1, 3: 2, 2: 1}.
        self.remaining = Counter(self.rules.fleet)

    def choose(self) -> Cell:
        """Sceglie una cella a caso tra quelle non ancora sparate.

        Returns:
            La cella `(riga, colonna)` su cui sparare.
        """
        # `sorted` dà un ordine fisso all'insieme (gli insiemi non hanno ordine):
        # così, a parità di seme del generatore, la scelta è riproducibile.
        # `rng.choice` poi estrae un elemento a caso dalla lista ordinata.
        return self.rng.choice(sorted(self.unshot))

    def feedback(
        self, r: int, c: int, result: ShotOutcome, sunk_cells: list[Cell] | None = None
    ) -> None:
        """`sunk_cells`: celle della nave affondata (il server le conosce e le comunica).

        Aggiorna lo stato dell'IA con l'esito dell'ultimo colpo.

        Args:
            r: riga della cella colpita.
            c: colonna della cella colpita.
            result: esito del colpo: "miss" (acqua), "hit" (colpito) oppure
                l'esito di affondamento.
            sunk_cells: solo se la nave è affondata, l'elenco delle sue celle.
        """
        # La cella è stata sparata: la si toglie da quelle disponibili
        # (`discard` non dà errore se la cella non c'è).
        self.unshot.discard((r, c))
        # Caso 1: acqua.
        if result == "miss":
            # Si ricorda la cella come acqua (serve al livello 4 per escludere
            # i posizionamenti che ci passano sopra).
            self.misses.add((r, c))
        # Caso 2: colpito ma non affondato.
        elif result == "hit":
            # Si aggiunge ai colpi "aperti": i livelli 2-4 spareranno qui attorno.
            self.open_hits.add((r, c))
        # Caso 3: nave affondata.
        else:
            # Celle della nave affondata; se il server non le fornisce si usa
            # almeno la cella appena colpita, per non perdere l'informazione.
            cells = set(sunk_cells or [(r, c)])
            # Quelle celle non sono più colpi aperti: la nave è chiusa, non va
            # più inseguita.
            self.open_hits -= cells
            # Le si aggiunge all'insieme delle celle affondate (`|=` = unione).
            self.sunk |= cells
            # Regola "navi non a contatto": vale solo se il livello la sfrutta
            # e se le regole vietano davvero le navi adiacenti.
            if self.USES_NO_TOUCH_RULE and not self.rules.allow_adjacent:
                # "Alone" (halo) = tutte le celle che toccano la nave, anche in
                # diagonale: per ogni cella della nave si prendono gli spostamenti
                # -1/0/+1 su riga e colonna (le 9 celle del quadrato 3x3), poi si
                # tolgono le celle della nave stessa.
                # Nota: le celle fuori griglia entrano nell'insieme ma vengono
                # scartate subito sotto dall'intersezione con `unshot`.
                halo = {
                    (r + dr, c + dc) for r, c in cells for dr in (-1, 0, 1) for dc in (-1, 0, 1)
                } - cells
                # Le celle dell'alone ancora da sparare sono acqua certa: si
                # registrano come acqua (`&` = intersezione) ...
                self.misses |= halo & self.unshot
                # ... e si tolgono da quelle candidate, così l'IA non ci spreca colpi.
                self.unshot -= halo
            # Lunghezza della nave affondata = numero delle sue celle.
            size = len(cells)
            # Se risultano ancora navi di quella lunghezza, se ne toglie una.
            # Il controllo evita valori negativi in caso di dati incoerenti
            # (es. affondamento comunicato senza tutte le celle).
            if self.remaining[size]:
                self.remaining[size] -= 1
