# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Ciclo di vita di una connessione WebSocket: Origin, rate limit, parsing, dispatch.

Per ogni client connesso a /ws il flusso è:

1. controllo dell'header Origin durante l'handshake (connessione rifiutata se
   l'origine non è tra quelle ammesse);
2. ciclo di ricezione: rate limit, controllo dimensione del frame, validazione
   del JSON con pydantic;
3. smistamento del messaggio valido all'azione corrispondente sulla stanza;
4. alla chiusura, il giocatore viene staccato dalla stanza ma non la abbandona,
   così può riconnettersi con ``resume`` entro la finestra di grazia.
"""

# Permette di scrivere le annotazioni di tipo senza valutarle subito.
from __future__ import annotations

# Modulo standard per scrivere i log.
import logging

# Tipo della connessione WebSocket fornito da FastAPI/Starlette.
from fastapi import WebSocket

# Eccezione sollevata da pydantic quando un messaggio non rispetta lo schema.
from pydantic import ValidationError

# Configurazione: origini ammesse, limiti di rate e di dimensione dei frame.
from app import config

# GameError: errore "previsto" del gioco (mossa non valida, fase sbagliata...);
# Ship: la nave nel formato usato dalla logica di gioco.
from app.game import GameError, Ship

# Modelli dei messaggi in arrivo, più le funzioni per validarli (parse) e per
# costruire i messaggi d'errore (error).
from app.protocol import (
    CreateRoom,
    JoinRoom,
    Leave,
    Ping,
    Place,
    Rematch,
    Resume,
    Shoot,
    error,
    parse,
)

# Player: giocatore in una stanza; Room: una stanza; RoomManager: l'elenco delle stanze.
from app.rooms import Player, Room, RoomManager

# Stato di una singola connessione (stanza corrente, rate limit).
from app.ws.connection import Connection

# Logger dedicato a questo modulo: nei log le righe appaiono come "battaglianavale.ws".
log = logging.getLogger("battaglianavale.ws")


# Codice di chiusura WebSocket standard 1008 "Policy Violation": il client ha
# violato una regola del server (origine non ammessa, troppi messaggi).
POLICY_VIOLATION = 1008


# Codice di chiusura applicativo (la fascia 4000-4999 è libera per le applicazioni):
# dice al frontend che la sessione è stata ripresa altrove e non deve riconnettersi.
REPLACED = 4000  # sessione ripresa da un'altra connessione


def client_ip(ws: WebSocket) -> str:
    """Ricava l'indirizzo IP del client, solo per scriverlo nei log.

    Args:
        ws: la connessione WebSocket.

    Returns:
        L'IP del client, oppure "?" se non è disponibile.
    """
    # nginx aggiunge l'IP reale in coda a X-Forwarded-For; usato solo per i log
    # Header assente: stringa vuota, così il codice sotto funziona comunque.
    xff = ws.headers.get("x-forwarded-for", "")
    # rsplit(",", 1)[-1] prende l'ultima voce della lista: è quella scritta dal
    # nostro nginx, mentre le voci precedenti le può inventare il client e non
    # sono affidabili. Se l'header manca si ripiega sull'indirizzo della
    # connessione TCP (che dietro nginx è quello del proxy) o su "?".
    return xff.rsplit(",", 1)[-1].strip() or (ws.client.host if ws.client else "?")


async def handle(ws: WebSocket, manager: RoomManager) -> None:
    """Gestisce una connessione WebSocket dall'apertura alla chiusura.

    Args:
        ws: la connessione appena arrivata su /ws, non ancora accettata.
        manager: il gestore delle stanze condiviso da tutto il server.
    """
    # Calcola l'IP una volta sola, per tutte le righe di log di questa connessione.
    ip = client_ip(ws)
    # CORS non protegge i WebSocket: l'Origin va controllato a mano
    # Il browser invia sempre l'header Origin con la pagina che apre il WebSocket:
    # se non è tra le origini ammesse (o manca) la connessione viene rifiutata,
    # così un sito estraneo non può usare il browser di un utente per giocare
    # al suo posto. Con ALLOWED_ORIGINS vuota viene rifiutato tutto.
    if ws.headers.get("origin") not in config.ALLOWED_ORIGINS:
        # Traccia il rifiuto nei log, utile per diagnosticare configurazioni errate.
        log.warning("ws_rejected reason=origin ip=%s", ip)
        # Chiudere prima di accept() fa fallire l'handshake.
        await ws.close(code=POLICY_VIOLATION)
        return
    # Origine valida: completa l'handshake e apre la connessione.
    await ws.accept()
    # Crea lo stato associato a questa connessione.
    conn = Connection(ws)
    log.info("ws_open ip=%s", ip)
    # try/finally garantisce la pulizia della stanza qualunque sia il motivo
    # dell'uscita dal ciclo (chiusura normale, errore imprevisto, rate limit).
    try:
        # Ciclo di ricezione: un giro per ogni frame inviato dal client.
        while True:
            # Attende il prossimo evento della connessione (messaggio o disconnessione).
            frame = await ws.receive()
            # Il client ha chiuso la connessione: si esce dal ciclo.
            if frame["type"] == "websocket.disconnect":
                break
            # Rate limit: il controllo avviene prima di qualsiasi altro lavoro,
            # così un client che inonda il server di messaggi costa il meno possibile.
            if not conn.allow():
                # Conta la violazione...
                conn.violations += 1
                # ...e avvisa il client, che può rallentare.
                await conn.send(error("rate_limited", "troppi messaggi"))
                # Troppe violazioni: il client non rallenta, quindi viene disconnesso.
                if conn.violations >= config.RATE_MAX_VIOLATIONS:
                    log.warning("ws_closed reason=rate_limit ip=%s", ip)
                    await ws.close(code=POLICY_VIOLATION)
                    break
                # Altrimenti il messaggio viene scartato e si passa al successivo.
                continue
            # Contenuto testuale del frame; è None se il client ha inviato dati binari.
            text = frame.get("text")
            # Sono accettati solo frame di testo fino a MAX_FRAME_BYTES byte. La
            # dimensione si misura in byte (encode() in UTF-8) e non in caratteri,
            # perché un carattere accentato o un'emoji occupa più byte.
            if text is None or len(text.encode()) > config.MAX_FRAME_BYTES:
                # Errore al client, ma la connessione resta aperta.
                await conn.send(error("bad_message", "frame non valido o troppo grande"))
                continue
            try:
                # Valida il JSON e lo trasforma nel modello del messaggio.
                msg = parse(text)
            # Messaggio malformato: si rimanda al client il primo errore trovato da
            # pydantic (o una stringa vuota, sostituita dal codice) senza chiudere
            # la connessione: un client con un bug non va disconnesso.
            except ValidationError as e:
                await conn.send(error("bad_message", e.errors()[0]["msg"] if e.errors() else ""))
                continue
            try:
                # Esegue l'azione richiesta dal messaggio.
                await dispatch(conn, msg, manager)
            # Errore di gioco previsto (es. sparo fuori turno): viene comunicato al
            # client con il suo codice e la connessione continua normalmente.
            except GameError as e:
                await conn.send(error(e.code, str(e)))
    finally:
        # Stacca la connessione dalla stanza senza abbandonare la partita.
        await _detach(conn, manager)
        log.info("ws_close ip=%s", ip)


async def _detach(conn: Connection, manager: RoomManager) -> None:
    """La connessione esce dalla stanza senza abbandonarla (resume possibile).

    Il giocatore resta nella stanza come disconnesso: durante la partita l'avversario
    viene avvisato e parte la finestra di grazia (GRACE_S) entro cui riconnettersi.

    Args:
        conn: la connessione da staccare.
        manager: il gestore delle stanze.
    """
    # Cerca la stanza corrente; get() restituisce None se nel frattempo è stata
    # eliminata (es. dalla pulizia periodica). Senza codice non c'è stanza.
    room = manager.rooms.get(conn.code) if conn.code else None
    # La connessione non appartiene più a nessuna stanza: evita doppie pulizie.
    conn.code = None
    if room:
        # Il lock della stanza impedisce che due operazioni la modifichino insieme
        # (per esempio un colpo dell'avversario mentre si gestisce la disconnessione).
        async with room.lock:
            # Segna il giocatore come disconnesso, passando conn perché la stanza
            # possa ignorare la chiamata se quel posto è già di un'altra connessione.
            await room.disconnect(conn.idx, conn)


async def _leave(conn: Connection, manager: RoomManager) -> None:
    """Abbandono definitivo della stanza corrente, se c'è.

    A differenza di ``_detach`` il giocatore perde il suo posto. Se la stanza
    resta senza giocatori viene eliminata.

    Args:
        conn: la connessione che abbandona.
        manager: il gestore delle stanze.
    """
    # Stanza corrente, o None se la connessione non è in nessuna stanza.
    room = manager.rooms.get(conn.code) if conn.code else None
    # La connessione non appartiene più a nessuna stanza.
    conn.code = None
    if room:
        # Modifica la stanza in esclusiva.
        async with room.lock:
            # Aggiorna l'ultimo momento di attività (per la scadenza per inattività).
            room.touch()
            # leave() restituisce True se la stanza è rimasta vuota: allora si elimina.
            if await room.leave(conn.idx):
                manager.delete(room.code)


def _current(conn: Connection, manager: RoomManager) -> Room:
    """Restituisce la stanza in cui si trova la connessione.

    Args:
        conn: la connessione del giocatore.
        manager: il gestore delle stanze.

    Returns:
        La stanza corrente.

    Raises:
        GameError: se la connessione non è in nessuna stanza ("wrong_phase") o
            se la stanza non esiste più (sollevato da ``manager.get``).
    """
    # Comandi come place o shoot hanno senso solo dentro una stanza.
    if conn.code is None:
        raise GameError("wrong_phase", "nessuna stanza attiva")
    return manager.get(conn.code)


async def dispatch(conn: Connection, msg, manager: RoomManager) -> None:
    """Esegue l'azione corrispondente a un messaggio già validato.

    Args:
        conn: la connessione che ha inviato il messaggio.
        msg: il messaggio validato (uno dei modelli di app.protocol).
        manager: il gestore delle stanze.

    Raises:
        GameError: se l'azione non è ammessa; ``handle`` la trasforma in un
            messaggio ``error`` per il client.
    """
    # match/case sceglie il ramo in base alla classe del messaggio.
    match msg:
        # Keep-alive: risponde subito con pong, senza toccare nessuna stanza.
        case Ping():
            await conn.send({"t": "pong"})

        # Creazione di una nuova stanza.
        case CreateRoom():
            # Se il giocatore era già in un'altra stanza, prima la abbandona.
            await _leave(conn, manager)
            # Crea la stanza con modalità, livello del computer e regola sulle navi
            # a contatto; solleva GameError("room_full") se si è raggiunto MAX_ROOMS.
            room = manager.create(msg.mode, msg.level, msg.adjacent)
            # Modifica la stanza in esclusiva.
            async with room.lock:
                # Il creatore occupa il posto 0 (giocatore A).
                p = room.players[0] = Player(msg.nick)
                # Collega il giocatore a questa connessione per potergli inviare messaggi.
                p.conn = conn
                # Ricorda nella connessione in quale stanza e in quale posto si trova.
                conn.code, conn.idx = room.code, 0
                # Conferma l'ingresso (contiene codice stanza e token per il resume).
                await conn.send(room.room_joined(0))
                # Comunica la fase attuale della partita (es. in attesa dell'avversario).
                await conn.send({"t": "phase", "phase": room.phase})

        # Ingresso in una stanza esistente.
        case JoinRoom():
            # Cerca la stanza prima di lasciare quella attuale: se il codice è
            # sbagliato GameError interrompe qui e il giocatore non perde nulla.
            room = manager.get(msg.code)
            # Abbandona l'eventuale stanza precedente.
            await _leave(conn, manager)
            async with room.lock:
                room.touch()
                # Aggiunge il giocatore (errore se la stanza è piena o in modalità ai)
                # e salva il posto assegnato.
                conn.idx = await room.join(msg.nick, conn)
                # Registra la stanza solo dopo che l'ingresso è riuscito.
                conn.code = room.code

        # Ripresa di una sessione con il token segreto.
        case Resume():
            # Stanza indicata dal client (GameError se non esiste).
            room = manager.get(msg.code)
            # Posto (0 o 1) a cui appartiene il token, o None se non corrisponde.
            idx = room.find_token(msg.token)
            # Token sbagliato: stesso errore di stanza inesistente, così chi prova
            # a indovinare non sa se la stanza esiste.
            if idx is None:
                raise GameError("room_not_found", "stanza inesistente o token non valido")
            # Se questa connessione occupava un altro posto o un'altra stanza, prima
            # la si stacca da lì (senza abbandonare la partita).
            if conn.code != room.code or conn.idx != idx:
                await _detach(conn, manager)
            async with room.lock:
                room.touch()
                # Connessione che occupava il posto finora (può essere ancora aperta,
                # per esempio una vecchia scheda del browser).
                old = room.players[idx].conn
                # La nuova connessione prende il posto del giocatore.
                conn.code, conn.idx = room.code, idx
                # La stanza ricollega il giocatore e gli rimanda lo stato della partita.
                await room.resume(idx, conn)
            # Chi possiede il token prende il controllo della sessione: la vecchia
            # connessione, se diversa da questa, viene chiusa con codice REPLACED.
            # isinstance esclude il caso in cui il posto non aveva connessione (None).
            if isinstance(old, Connection) and old is not conn:
                # La vecchia connessione non è più in una stanza: quando si chiuderà
                # il suo _detach non toccherà il giocatore appena ripreso.
                old.code = None
                try:
                    await old.ws.close(code=REPLACED)
                # Se era già chiusa non c'è nulla da fare.
                except Exception:
                    pass

        # Abbandono volontario della stanza.
        case Leave():
            await _leave(conn, manager)

        # Schieramento della flotta.
        case Place():
            # Stanza corrente (errore se il giocatore non è in nessuna stanza).
            room = _current(conn, manager)
            async with room.lock:
                room.touch()
                # Converte le navi dal formato del protocollo a quello del gioco.
                ships = [Ship(s.size, s.r, s.c, s.horizontal) for s in msg.ships]
                # La stanza verifica flotta e posizioni e registra lo schieramento.
                await room.place(conn.idx, ships)

        # Colpo sulla griglia avversaria.
        case Shoot():
            room = _current(conn, manager)
            async with room.lock:
                room.touch()
                # La stanza controlla turno e coordinate e notifica il risultato.
                await room.shoot(conn.idx, msg.r, msg.c)

        # Richiesta di rivincita.
        case Rematch():
            room = _current(conn, manager)
            async with room.lock:
                room.touch()
                # Contro il computer la nuova partita parte subito; in pvp quando l'hanno
                # chiesta entrambi (altrimenti l'avversario riceve l'offerta).
                await room.rematch(conn.idx)
