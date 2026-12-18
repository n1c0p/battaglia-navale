// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// WebSocket con riconnessione automatica (backoff esponenziale) e heartbeat.

import type { ClientMsg, ServerMsg } from '../state/types'

// Ogni 25 secondi inviamo un `ping`: molti proxy e reverse proxy chiudono le connessioni
// che restano silenziose troppo a lungo (spesso 60 s), e il traffico periodico lo evita.
const HEARTBEAT_MS = 25_000

/** Attesa prima del tentativo n (0-based): 1 s, 2 s, 4 s, 8 s, poi 10 s. */
// Backoff esponenziale: l'attesa raddoppia a ogni tentativo fallito (1000 * 2^n ms), per
// non martellare un server in difficoltà, ma con un tetto di 10 s per riconnettersi
// comunque in fretta quando il server torna.
export const backoffMs = (attempt: number) => Math.min(1000 * 2 ** attempt, 10_000)

/** URL del WebSocket, sullo stesso host della pagina. */
export function wsUrl(loc: Pick<Location, 'protocol' | 'host'> = location): string {
  // Pagina in HTTPS → WebSocket cifrato (wss), altrimenti ws. L'endpoint è sempre /ws.
  // `loc` è un parametro (di default la `location` del browser) per poterlo testare.
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws`
}

// Funzioni che l'app fornisce per reagire agli eventi del socket.
export interface SocketHandlers {
  // Chiamata per ogni messaggio JSON ricevuto dal server.
  onMessage: (msg: ServerMsg) => void
  onOpen: () => void // anche dopo ogni riconnessione: qui si invia `resume`
  // Chiamata quando la connessione cade (seguirà un tentativo di riconnessione).
  onDown: () => void
  onReplaced: () => void // partita ripresa in un'altra scheda: niente riconnessione
}

// Codice di chiusura (applicativo, 4000-4999 sono liberi) con cui il server chiude la
// vecchia connessione quando la stessa sessione viene ripresa in un'altra scheda.
// Riconnettersi qui farebbe solo "rubare" la sessione avanti e indietro tra le schede.
export const CLOSE_REPLACED = 4000

/** Connessione WebSocket che si riconnette da sola. */
export class GameSocket {
  // Il WebSocket corrente (cambia a ogni riconnessione).
  private ws: WebSocket | null = null
  // Numero di tentativi falliti consecutivi, usato per calcolare il backoff.
  private attempt = 0
  // Timer del prossimo tentativo di riconnessione.
  private retryTimer: number | undefined
  // Timer del ping periodico.
  private heartbeat: number | undefined
  // true dopo una chiusura voluta: da lì in poi non ci si riconnette più.
  private closed = false
  // Indirizzo del server.
  private readonly url: string
  // Gestori degli eventi forniti dall'app.
  private readonly h: SocketHandlers

  constructor(url: string, handlers: SocketHandlers) {
    // Memorizza parametri e gestori...
    this.url = url
    this.h = handlers
    // ...e apre subito la prima connessione.
    this.connect()
  }

  /** Apre una nuova connessione e collega i gestori degli eventi. */
  private connect() {
    // Crea il WebSocket; la connessione procede in background.
    const ws = new WebSocket(this.url)
    this.ws = ws
    // Connessione aperta.
    ws.onopen = () => {
      // Riuscita: il prossimo backoff ripartirà da 1 s.
      this.attempt = 0
      // Avvia il ping periodico per tenere viva la connessione.
      this.heartbeat = window.setInterval(() => this.send({ t: 'ping' }), HEARTBEAT_MS)
      // Avvisa l'app (che, se ha una sessione, invierà `resume`).
      this.h.onOpen()
    }
    // Messaggio in arrivo.
    ws.onmessage = (ev) => {
      let msg: ServerMsg
      try {
        // Il server invia testo JSON: lo decodifica e lo tratta come messaggio del protocollo.
        msg = JSON.parse(ev.data as string) as ServerMsg
      } catch {
        return // frame non JSON: ignorato
      }
      // Passa il messaggio all'app.
      this.h.onMessage(msg)
    }
    // Connessione chiusa (da noi, dal server o per un problema di rete).
    ws.onclose = (ev) => {
      // Ferma il ping: su questa connessione non serve più.
      window.clearInterval(this.heartbeat)
      // Chiusura voluta da noi con close(): niente riconnessione.
      if (this.closed) return
      // Sessione presa da un'altra scheda: ci fermiamo per sempre e lo diciamo all'app.
      if (ev.code === CLOSE_REPLACED) {
        this.closed = true
        this.h.onReplaced()
        return
      }
      // Caduta inattesa: avvisa l'app...
      this.h.onDown()
      // ...e programma un nuovo tentativo dopo l'attesa di backoff, incrementando il
      // contatore (attempt++ usa il valore attuale e poi lo aumenta di 1).
      this.retryTimer = window.setTimeout(() => this.connect(), backoffMs(this.attempt++))
    }
  }

  /** Invia un messaggio; restituisce false se la connessione non è aperta. */
  send(msg: ClientMsg): boolean {
    // Senza connessione aperta il messaggio non si può inviare: lo segnaliamo al chiamante.
    if (this.ws?.readyState !== WebSocket.OPEN) return false
    // Il protocollo usa testo JSON.
    this.ws.send(JSON.stringify(msg))
    return true
  }

  /** Chiude definitivamente la connessione (es. quando il componente viene smontato). */
  close() {
    // Segna la chiusura come voluta, così onclose non tenterà di riconnettersi.
    this.closed = true
    // Annulla un'eventuale riconnessione già programmata e il ping.
    window.clearTimeout(this.retryTimer)
    window.clearInterval(this.heartbeat)
    // Chiude il WebSocket, se esiste.
    this.ws?.close()
  }
}
