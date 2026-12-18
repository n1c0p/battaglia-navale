# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Applicazione FastAPI: /ws, /healthz, frontend statico con fallback SPA.

Punto d'ingresso del server (``uvicorn app.main:app``). Configura i log, crea il
gestore delle stanze, avvia la pulizia periodica, aggiunge gli header di
sicurezza e di cache a ogni risposta HTTP e serve il frontend compilato.

Va eseguito con un solo worker: le stanze vivono nella memoria del processo e
più processi non le condividerebbero.
"""

# asyncio: task in background e attese non bloccanti.
import asyncio

# contextlib: utilità per i context manager (qui suppress, per ignorare un'eccezione).
import contextlib

# Modulo standard per i log.
import logging

# Decoratore che trasforma una funzione generatore asincrona in un context manager.
from contextlib import asynccontextmanager

# FastAPI: l'applicazione web; Request: una richiesta HTTP; WebSocket: una connessione WS.
from fastapi import FastAPI, Request, WebSocket

# Risposta HTTP che invia il contenuto di un file.
from fastapi.responses import FileResponse

# Applicazione che serve i file di una cartella (il frontend compilato).
from fastapi.staticfiles import StaticFiles

# Configurazione letta dalle variabili d'ambiente.
from app import config

# Gestore di tutte le stanze di gioco in memoria.
from app.rooms import RoomManager

# Funzione che gestisce una singola connessione WebSocket.
from app.ws import handle

# Configura il logging di tutto il processo: livello da LOG_LEVEL e formato con
# data e ora, livello, nome del logger e messaggio.
logging.basicConfig(level=config.LOG_LEVEL, format="%(asctime)s %(levelname)s %(name)s %(message)s")

# Senza origini ammesse il gioco non può funzionare: lo si segnala all'avvio con un
# avviso ben visibile, invece di lasciar scoprire il problema dai client rifiutati.
if not config.ALLOWED_ORIGINS:
    logging.getLogger("battaglianavale").warning(
        "ALLOWED_ORIGINS vuota: tutte le connessioni WebSocket saranno rifiutate"
    )

# ponytail: stato in RAM, richiede un solo worker uvicorn (vedi SPEC §2)
# Unica istanza condivisa da tutte le connessioni del processo.
manager = RoomManager()


async def _cleanup_loop() -> None:
    """Elimina periodicamente le stanze scadute, all'infinito.

    Gira come task in background finché l'applicazione resta attiva.
    """
    while True:
        # Attende CLEANUP_EVERY_S secondi senza bloccare il resto del server.
        await asyncio.sleep(config.CLEANUP_EVERY_S)
        # Rimuove le stanze in attesa o inattive da troppo tempo, liberando memoria.
        manager.cleanup()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ciclo di vita dell'applicazione: codice eseguito all'avvio e allo spegnimento.

    Args:
        _: l'applicazione FastAPI (non usata, richiesta dalla firma).
    """
    # All'avvio: lancia la pulizia periodica in background.
    task = asyncio.create_task(_cleanup_loop())
    # Qui il server resta in funzione e serve le richieste.
    yield
    # Allo spegnimento: chiede l'interruzione del task di pulizia...
    task.cancel()
    # ...e ne attende la fine, ignorando la CancelledError che la cancellazione
    # provoca, così lo spegnimento è pulito e senza errori nei log.
    with contextlib.suppress(asyncio.CancelledError):
        await task


# Crea l'applicazione. La documentazione automatica (/docs, /redoc, /openapi.json)
# è disattivata: non serve ai giocatori ed esporrebbe dettagli interni.
app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def _ws_origin(origin: str) -> str:
    """Converte un'origine HTTP nel corrispondente indirizzo WebSocket.

    Args:
        origin: es. "https://battaglianavale.nicop.eu".

    Returns:
        Es. "wss://battaglianavale.nicop.eu" (https -> wss, http -> ws).
    """
    # Sostituisce solo il prefisso (count 1); al massimo uno dei due replace ha effetto.
    return origin.replace("https://", "wss://", 1).replace("http://", "ws://", 1)


# Content-Security-Policy: dice al browser da dove la pagina può caricare risorse,
# limitando i danni di un'eventuale iniezione di codice. Le direttive sono unite
# con "; " come richiede la sintassi dell'header.
CSP = "; ".join(
    [
        # Di default solo risorse dallo stesso dominio del sito.
        "default-src 'self'",
        # Connessioni (fetch, WebSocket) solo verso il sito stesso e gli indirizzi
        # ws/wss delle origini ammesse: uno script iniettato non può inviare dati altrove.
        "connect-src 'self' " + " ".join(_ws_origin(o) for o in config.ALLOWED_ORIGINS),
        # Immagini dal sito o incorporate come data: URI.
        "img-src 'self' data:",
        # Vieta il tag <base>, che potrebbe dirottare i link relativi.
        "base-uri 'none'",
        # I form possono inviare dati solo al sito stesso.
        "form-action 'self'",
        # Nessun sito può incorporare il gioco in un iframe (protezione dal clickjacking).
        "frame-ancestors 'none'",
    ]
)


# Middleware: funzione eseguita attorno a ogni richiesta HTTP (non sui WebSocket).
@app.middleware("http")
async def security_and_cache_headers(request: Request, call_next):
    """Aggiunge a ogni risposta HTTP gli header di sicurezza e di cache.

    Args:
        request: la richiesta in arrivo.
        call_next: funzione che passa la richiesta al resto dell'applicazione.

    Returns:
        La risposta con gli header aggiunti.
    """
    # Lascia elaborare la richiesta e ottiene la risposta.
    response = await call_next(request)
    # Alias breve per gli header della risposta.
    h = response.headers
    # setdefault aggiunge l'header solo se non è già presente, rispettando
    # eventuali valori impostati da una singola route.
    # nosniff: il browser non deve "indovinare" il tipo di un file diverso da
    # quello dichiarato (evita che un testo venga eseguito come script).
    h.setdefault("X-Content-Type-Options", "nosniff")
    # no-referrer: nessun indirizzo di provenienza inviato ad altri siti, così il
    # codice stanza contenuto nell'URL /r/{code} non trapela.
    h.setdefault("Referrer-Policy", "no-referrer")
    # La Content-Security-Policy costruita sopra.
    h.setdefault("Content-Security-Policy", CSP)
    # file con hash nel nome: cache lunga; tutto il resto (index.html) va rivalidato a ogni deploy
    # Solo per le risposte 200: un 404 messo in cache per un anno resterebbe
    # bloccato nel browser anche dopo che il file è stato pubblicato.
    if request.url.path.startswith("/assets/") and response.status_code == 200:
        # Un anno (31536000 secondi); immutable: il browser non deve nemmeno
        # ricontrollare, perché un contenuto nuovo avrebbe un nome nuovo.
        h["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        # no-cache: il browser può tenere una copia ma deve chiedere al server se è
        # ancora valida prima di usarla, così dopo un deploy riceve la versione nuova.
        h.setdefault("Cache-Control", "no-cache")
    return response


@app.get("/healthz")
async def healthz() -> dict:
    """Controllo di salute per il monitoraggio: il server risponde e quante stanze ci sono.

    Returns:
        Un dict con lo stato "ok" e il numero di stanze attive.
    """
    return {"status": "ok", "rooms": len(manager.rooms)}


@app.websocket("/ws")
async def ws_endpoint(websocket: WebSocket) -> None:
    """Endpoint WebSocket del gioco: delega tutto a app.ws.handle.

    Args:
        websocket: la connessione in arrivo.
    """
    await handle(websocket, manager)


# Il frontend viene servito solo se è stato compilato (index.html presente);
# in sviluppo il frontend gira sul suo server e questa parte viene saltata.
if (config.STATIC_DIR / "index.html").is_file():
    # Percorso della pagina principale della single page application.
    index = config.STATIC_DIR / "index.html"

    # Fallback SPA: /r/{code} (link d'invito a una stanza) non è un file reale,
    # quindi si restituisce index.html e il routing lo gestisce il frontend.
    # include_in_schema=False lo esclude dalla descrizione OpenAPI.
    @app.get("/r/{code}", include_in_schema=False)
    async def spa_room(code: str) -> FileResponse:
        """Restituisce index.html per i link d'invito /r/{code}.

        Args:
            code: codice stanza nell'URL; lo legge il frontend, qui non serve.

        Returns:
            Il file index.html.
        """
        return FileResponse(index)

    # Serve tutti gli altri file del frontend dalla radice. html=True fa
    # restituire index.html per "/". Va montato per ultimo perché "/" cattura
    # ogni percorso: le route definite prima (/healthz, /ws, /r/...) hanno la precedenza.
    app.mount("/", StaticFiles(directory=config.STATIC_DIR, html=True), name="web")
