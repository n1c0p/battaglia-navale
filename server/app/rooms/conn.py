# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Interfaccia minima di una connessione vista da una stanza.

La stanza non deve sapere se dall'altra parte c'è un vero WebSocket, un oggetto finto
usato nei test o altro: le basta poter inviare un messaggio. Per questo si definisce un
`Protocol` (tipizzazione strutturale): qualsiasi oggetto che abbia un metodo
`async send(msg: dict)` è considerato una `Conn`, senza dover ereditare da questa classe.
"""

# Rende le annotazioni di tipo "pigre" (valutate come stringhe): permette di usare
# sintassi moderne come `X | None` e riferimenti a classi non ancora definite.
from __future__ import annotations

# Protocol è la classe base di typing per descrivere un'interfaccia "a forma di anatra"
# (duck typing): conta quali metodi ha un oggetto, non da quale classe deriva.
from typing import Protocol


class Conn(Protocol):
    """Una connessione verso un client: deve solo saper inviare un messaggio.

    I messaggi sono dizionari Python semplici che rispettano il protocollo WebSocket
    del gioco (per esempio `{"t": "turn", "who": "you"}`); sarà l'implementazione
    concreta a serializzarli in JSON e spedirli sul socket.
    """

    # Firma richiesta: metodo asincrono che riceve il messaggio e non restituisce nulla.
    # I tre puntini `...` indicano che qui non c'è implementazione: è solo il contratto.
    async def send(self, msg: dict) -> None: ...
