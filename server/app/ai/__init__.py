# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""IA di Battaglia Navale, livelli 1-4. Python puro, nessuna dipendenza web.

Il pacchetto raccoglie le quattro intelligenze artificiali avversarie, dalla più
debole alla più forte:

1. `AI` (facile): spara a una cella casuale non ancora colpita.
2. `HuntTargetAI` (medio): "caccia e bersaglio", dopo un colpo a segno insiste
   sulle celle vicine.
3. `ParityAI` (difficile): come il livello 2, ma in caccia spara solo sulle celle
   di un colore della scacchiera.
4. `ProbabilityAI` (esperto): calcola per ogni cella quante disposizioni delle
   navi rimaste ci passano sopra e spara dove la probabilità è massima.

Tutte espongono la stessa interfaccia: `choose()` restituisce la cella `(r, c)`
su cui sparare, `feedback(r, c, result, sunk_cells)` comunica l'esito del colpo.
"""

# Permette di usare i tipi nelle annotazioni senza valutarli subito
# (es. `type[AI]` o `Rules | None`), utile anche su versioni di Python più vecchie.
from __future__ import annotations

# Modulo standard per i numeri casuali: ogni IA riceve un generatore `random.Random`.
import random

# Classe base, che è anche il livello 1 (tiro casuale).
from app.ai.base import AI

# Livello 2: caccia e bersaglio.
from app.ai.hunt_target import HuntTargetAI

# Livello 3: caccia e bersaglio con parità a scacchiera.
from app.ai.parity import ParityAI

# Livello 4: mappa di probabilità.
from app.ai.probability import ProbabilityAI

# Regole della partita (dimensione griglia, flotta, navi a contatto sì/no).
from app.game import Rules

# Tabella che associa il numero di livello (1-4) alla classe che lo implementa.
# Il tipo `type[AI]` indica "una classe che è AI o una sua sottoclasse":
# così chi la usa sa che può istanziarla con gli stessi argomenti.
LEVELS: dict[int, type[AI]] = {1: AI, 2: HuntTargetAI, 3: ParityAI, 4: ProbabilityAI}


def make_ai(level: int, rules: Rules | None = None, rng: random.Random | None = None) -> AI:
    """Crea l'IA del livello richiesto.

    Args:
        level: livello di difficoltà, da 1 (facile) a 4 (esperto).
        rules: regole della partita; se `None` l'IA usa le regole predefinite.
        rng: generatore casuale; passarne uno con seme fisso rende le partite
            riproducibili (utile nei test e nel benchmark).

    Returns:
        Un'istanza della classe corrispondente al livello.

    Raises:
        KeyError: se `level` non è tra 1 e 4.
    """
    # Cerca la classe nella tabella LEVELS e la istanzia passando regole e
    # generatore casuale; un livello inesistente solleva KeyError.
    return LEVELS[level](rules, rng)


# Elenco dei nomi esportati dal pacchetto: è ciò che si ottiene con
# `from app.ai import *` e documenta l'interfaccia pubblica del modulo.
__all__ = ["AI", "LEVELS", "HuntTargetAI", "ParityAI", "ProbabilityAI", "make_ai"]
