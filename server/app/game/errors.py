# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Errore di regola del gioco.

Un'unica eccezione per tutte le violazioni delle regole: il codice web che usa questo
pacchetto la intercetta e la trasforma in un messaggio d'errore per il client.
"""


class GameError(Exception):
    """Violazione delle regole. `code` coincide con i codici d'errore del protocollo.

    I codici usati sono quelli del protocollo WebSocket: `invalid_placement` (flotta non
    valida), `already_shot` (cella già colpita), `not_your_turn` (non tocca a te),
    `wrong_phase` (azione non ammessa nella fase corrente), `bad_message` (dati non validi,
    ad esempio coordinate fuori griglia). Così il server può inoltrare il codice al client
    così com'è, senza tabelle di conversione.

    Args:
        code: codice d'errore leggibile dalla macchina (uno di quelli sopra).
        message: descrizione leggibile da una persona; se vuota si usa il codice stesso.
    """

    def __init__(self, code: str, message: str = ""):
        # Inizializza l'eccezione base con un testo: il messaggio se c'è, altrimenti il
        # codice, così `str(errore)` non è mai vuoto (utile nei log e nei test).
        super().__init__(message or code)
        # Salva il codice come attributo, perché il chiamante lo legge per rispondere al
        # client con l'errore giusto.
        self.code = code
