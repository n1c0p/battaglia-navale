# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Server Battaglia Navale.

Pacchetto radice del backend. Contiene i sottopacchetti:

- ``app.game``: regole e logica pura del gioco (griglia, navi, colpi);
- ``app.rooms``: stanze di gioco tenute in memoria e i loro giocatori;
- ``app.protocol``: validazione dei messaggi WebSocket in arrivo dai client;
- ``app.ws``: gestione delle singole connessioni WebSocket;
- ``app.config``: configurazione letta dalle variabili d'ambiente;
- ``app.main``: applicazione FastAPI che espone /ws, /healthz e il frontend.

Questo file non esegue codice: serve solo a rendere ``app`` un pacchetto Python.
"""
