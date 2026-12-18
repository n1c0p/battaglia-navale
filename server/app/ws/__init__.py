# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Gestione delle connessioni WebSocket.

- ``Connection``: stato di una singola connessione aperta (stanza, rate limit);
- ``handle``: ciclo di vita completo di una connessione, usato da main.py su /ws.
"""

# Riesporta le due cose che servono fuori dal pacchetto, così gli altri moduli
# scrivono "from app.ws import handle" senza conoscere i file interni.
from app.ws.connection import Connection
from app.ws.handler import handle

# Nomi pubblici del pacchetto (segnala ai linter che gli import sono voluti).
__all__ = ["Connection", "handle"]
