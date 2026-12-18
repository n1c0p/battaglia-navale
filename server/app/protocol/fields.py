# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Campi validati e riusati dai messaggi: nickname, codice stanza, coordinate.

Ogni campo è un tipo ``Annotated``: un tipo Python base (str, int) con allegati
i vincoli che pydantic applica quando valida un messaggio. Definirli una volta
qui evita di ripetere le stesse regole in ogni modello di ``messages.py``.
"""

# Permette di scrivere le annotazioni di tipo senza valutarle subito.
from __future__ import annotations

# unicodedata dice a quale categoria Unicode appartiene un carattere.
import unicodedata

# Annotated aggiunge metadati (i vincoli di pydantic) a un tipo normale.
from typing import Annotated

# AfterValidator esegue una funzione dopo la validazione base del tipo;
# Field esprime vincoli semplici come lunghezza massima, pattern, minimo e massimo.
from pydantic import AfterValidator, Field


def _clean_nick(v: str) -> str:
    """Pulisce e valida un nickname.

    Args:
        v: il nickname così come inviato dal client.

    Returns:
        Il nickname senza caratteri di controllo e senza spazi iniziali o finali.

    Raises:
        ValueError: se dopo la pulizia il nickname non ha da 1 a 20 caratteri;
            pydantic la trasforma in un errore di validazione.
    """
    # Toglie tutti i caratteri di categoria Unicode "C*" (controllo, formato,
    # non assegnati...): a capo, tabulazioni, caratteri invisibili o di direzione
    # del testo potrebbero rompere l'interfaccia o far sembrare uguali due nomi.
    # strip() elimina poi gli spazi all'inizio e alla fine.
    v = "".join(ch for ch in v if not unicodedata.category(ch).startswith("C")).strip()
    # La lunghezza si controlla dopo la pulizia: un nome fatto solo di spazi o di
    # caratteri invisibili risulterebbe vuoto e viene rifiutato.
    if not 1 <= len(v) <= 20:
        raise ValueError("il nickname deve avere da 1 a 20 caratteri")
    # Restituisce il valore pulito: è questo che finisce nel modello validato.
    return v


# Nickname: stringa di al massimo 100 caratteri grezzi (limite largo che scarta
# subito input enormi prima di analizzarli carattere per carattere), poi pulita e
# ricontrollata da _clean_nick (da 1 a 20 caratteri effettivi).
Nick = Annotated[str, Field(max_length=100), AfterValidator(_clean_nick)]


# Codice stanza: esattamente 5 caratteri alfanumerici ASCII (il pattern regex
# ancorato con ^ e $ non lascia passare altro). Dopo la validazione viene
# convertito in maiuscolo, così "ab12c" e "AB12C" indicano la stessa stanza.
RoomCode = Annotated[str, Field(pattern=r"^[A-Za-z0-9]{5}$"), AfterValidator(lambda v: v.upper())]


# Coordinata di una cella: intero da 0 a 99. È solo un primo filtro contro numeri
# assurdi; il controllo rispetto alla dimensione reale della griglia avviene dopo.
Coord = Annotated[int, Field(ge=0, le=99)]  # i limiti veri li controlla app.game (Board)
