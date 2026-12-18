# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Una connessione WebSocket aperta: invio sicuro e rate limit."""

# Permette di scrivere le annotazioni di tipo senza valutarle subito.
from __future__ import annotations

# time.monotonic() fornisce un orologio che non va mai indietro (a differenza
# dell'ora di sistema, che può essere corretta): adatto a misurare intervalli.
import time

# Tipo della connessione WebSocket fornito da FastAPI/Starlette.
from fastapi import WebSocket

# Configurazione: servono i parametri del rate limit.
from app import config


class Connection:
    """Stato del server associato a una connessione WebSocket aperta.

    Attributi:
        ws: la connessione WebSocket sottostante.
        code: codice della stanza in cui si trova il giocatore, o None.
        idx: posto del giocatore nella stanza (0 = giocatore A, 1 = giocatore B).
        tokens: gettoni disponibili nel token bucket del rate limit.
        last: istante (monotonic) dell'ultimo ricalcolo dei gettoni.
        violations: quante volte la connessione ha superato il rate limit.
    """

    def __init__(self, ws: WebSocket):
        """Crea lo stato per una connessione appena accettata.

        Args:
            ws: la connessione WebSocket già accettata.
        """
        # Tiene il riferimento alla connessione per poterci inviare messaggi.
        self.ws = ws
        self.code: str | None = None  # stanza corrente
        self.idx = 0  # 0 = A, 1 = B
        # Il secchio parte pieno: un client appena connesso può inviare subito
        # una raffica di RATE_BURST messaggi.
        self.tokens = float(config.RATE_BURST)
        # Momento di partenza da cui calcolare quanti gettoni ricaricare.
        self.last = time.monotonic()
        # Nessuna violazione del rate limit all'inizio.
        self.violations = 0

    async def send(self, msg: dict) -> None:
        """Invia un messaggio JSON al client senza mai sollevare eccezioni.

        Args:
            msg: il messaggio da serializzare in JSON e inviare.
        """
        try:
            # Converte il dict in JSON e lo spedisce come frame di testo.
            await self.ws.send_json(msg)
        # Se il client se n'è già andato l'invio fallisce: l'errore viene ignorato
        # perché altrimenti interromperebbe chi sta notificando entrambi i giocatori.
        except Exception:  # connessione già chiusa: ci pensa disconnect/grazia
            pass

    def allow(self) -> bool:
        """Token bucket: RATE_PER_S messaggi/s, burst RATE_BURST.

        Il "secchio" contiene gettoni: ogni messaggio ne consuma uno e il secchio
        si ricarica di RATE_PER_S gettoni al secondo, fino a un massimo di
        RATE_BURST. Così sono ammesse brevi raffiche ma non un flusso continuo
        troppo veloce, che servirebbe solo a sovraccaricare il server.

        Returns:
            True se il messaggio può essere elaborato, False se va rifiutato.
        """
        # Istante attuale, sullo stesso orologio usato per self.last.
        now = time.monotonic()
        # Ricarica i gettoni in proporzione al tempo trascorso dall'ultima volta,
        # senza superare la capienza massima del secchio.
        self.tokens = min(config.RATE_BURST, self.tokens + (now - self.last) * config.RATE_PER_S)
        # Il prossimo calcolo partirà da adesso.
        self.last = now
        # Meno di un gettone intero: il client sta inviando troppo, messaggio rifiutato.
        if self.tokens < 1:
            return False
        # Consuma un gettone per questo messaggio.
        self.tokens -= 1
        # Messaggio ammesso.
        return True
