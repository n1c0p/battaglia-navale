# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Giocatore umano di una stanza: nick, token e connessione corrente.

L'IA del server non è un `Player`: in modalità "ai" il posto del giocatore 1 nella
stanza resta `None` e le mosse dell'IA sono gestite direttamente da `Room`.
"""

# Annotazioni di tipo valutate in modo pigro (permette `Conn | None` ecc.).
from __future__ import annotations

# asyncio serve solo per l'annotazione del tipo di `grace_task` (un asyncio.Task).
import asyncio

# secrets genera valori casuali crittograficamente sicuri, adatti a fare da credenziale.
import secrets

# Conn è l'interfaccia della connessione: qualunque oggetto con `async send(msg)`.
from app.rooms.conn import Conn


class Player:
    """Un giocatore umano seduto in una stanza.

    Attributi:
        nick: nome scelto dal giocatore, mostrato all'avversario.
        token: token di sessione segreto, unica credenziale per riprendere il proprio
            posto dopo una disconnessione; non viene mai inviato all'avversario.
        conn: connessione attualmente aperta, oppure None se il giocatore è disconnesso.
        left: True se il giocatore ha abbandonato volontariamente la stanza.
        rematch: True se ha chiesto la rivincita dopo la fine della partita.
        grace_task: task in background che, scaduto il periodo di grazia per la
            riconnessione, assegna la sconfitta a tavolino; None se non è in corso.
    """

    def __init__(self, nick: str):
        """Crea il giocatore con il nick indicato e un token di sessione nuovo."""
        # Salva il nome visibile del giocatore.
        self.nick = nick
        # Genera 24 byte casuali codificati in base64 "url-safe" (circa 32 caratteri):
        # è impossibile da indovinare e chi lo possiede può riprendere questo posto.
        self.token = secrets.token_urlsafe(24)  # unica credenziale, mai inviata all'avversario
        # All'inizio nessuna connessione è associata: la imposta chi crea/unisce la stanza.
        self.conn: Conn | None = None
        # Il giocatore non ha ancora abbandonato la stanza.
        self.left = False
        # Nessuna richiesta di rivincita in sospeso.
        self.rematch = False
        # Nessun timer di grazia attivo (parte solo quando si disconnette durante il gioco).
        self.grace_task: asyncio.Task | None = None

    async def send(self, msg: dict) -> None:
        """Invia `msg` al giocatore se è connesso; altrimenti lo scarta in silenzio.

        Scartare è corretto: quando il giocatore si riconnette riceve comunque uno
        snapshot completo dello stato (`Room.snapshot`), quindi non perde informazioni.
        """
        # Se il giocatore è disconnesso (conn None) non c'è nessuno a cui inviare.
        if self.conn is not None:
            # Delega l'invio vero e proprio alla connessione (es. il WebSocket).
            await self.conn.send(msg)
