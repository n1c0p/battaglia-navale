// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// WebSocket con riconnessione automatica (backoff esponenziale) e heartbeat.

import type { ClientMsg, ServerMsg } from '../state/types'

const HEARTBEAT_MS = 25_000

/** Attesa prima del tentativo n (0-based): 1 s, 2 s, 4 s, 8 s, poi 10 s. */
export const backoffMs = (attempt: number) => Math.min(1000 * 2 ** attempt, 10_000)

export function wsUrl(loc: Pick<Location, 'protocol' | 'host'> = location): string {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws`
}

export interface SocketHandlers {
  onMessage: (msg: ServerMsg) => void
  onOpen: () => void // anche dopo ogni riconnessione: qui si invia `resume`
  onDown: () => void
  onReplaced: () => void // partita ripresa in un'altra scheda: niente riconnessione
}

export const CLOSE_REPLACED = 4000

export class GameSocket {
  private ws: WebSocket | null = null
  private attempt = 0
  private retryTimer: number | undefined
  private heartbeat: number | undefined
  private closed = false
  private readonly url: string
  private readonly h: SocketHandlers

  constructor(url: string, handlers: SocketHandlers) {
    this.url = url
    this.h = handlers
    this.connect()
  }

  private connect() {
    const ws = new WebSocket(this.url)
    this.ws = ws
    ws.onopen = () => {
      this.attempt = 0
      this.heartbeat = window.setInterval(() => this.send({ t: 'ping' }), HEARTBEAT_MS)
      this.h.onOpen()
    }
    ws.onmessage = (ev) => {
      let msg: ServerMsg
      try {
        msg = JSON.parse(ev.data as string) as ServerMsg
      } catch {
        return // frame non JSON: ignorato
      }
      this.h.onMessage(msg)
    }
    ws.onclose = (ev) => {
      window.clearInterval(this.heartbeat)
      if (this.closed) return
      if (ev.code === CLOSE_REPLACED) {
        this.closed = true
        this.h.onReplaced()
        return
      }
      this.h.onDown()
      this.retryTimer = window.setTimeout(() => this.connect(), backoffMs(this.attempt++))
    }
  }

  send(msg: ClientMsg): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false
    this.ws.send(JSON.stringify(msg))
    return true
  }

  close() {
    this.closed = true
    window.clearTimeout(this.retryTimer)
    window.clearInterval(this.heartbeat)
    this.ws?.close()
  }
}
