// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Stato del client: un solo useReducer alimentato dai messaggi del server.

import { key } from './fleet'
import type { GameOver, Mode, Phase, ServerMsg, ShipPos, ShotOutcome, SunkShip, Who } from './types'

export interface Session {
  code: string
  token: string
}

export type ConnStatus = 'connecting' | 'open' | 'reconnecting'

export interface GameState {
  conn: ConnStatus
  session: Session | null
  resuming: boolean
  you: 'A' | 'B' | null
  mode: Mode | null
  level: number | null
  adjacent: boolean // regola della stanza: navi a contatto ammesse
  phase: Phase | null // null = lobby
  opponentNick: string | null
  opponentAway: number | null // secondi di grazia, se l'avversario è disconnesso
  opponentGone: boolean // ha lasciato la partita finita
  placed: boolean
  myShips: ShipPos[]
  received: Record<string, ShotOutcome> // colpi subiti
  fired: Record<string, ShotOutcome> // colpi sparati
  oppSunk: SunkShip[]
  turn: Who | null
  lastShot: { by: Who; r: number; c: number; result: ShotOutcome } | null
  gameOver: GameOver | null
  rematchOffered: boolean
  rematchSent: boolean
  error: string | null // codice d'errore da mostrare
}

export type Action =
  | { type: 'server'; msg: ServerMsg }
  | { type: 'conn'; status: ConnStatus }
  | { type: 'resuming' }
  | { type: 'placeSent'; ships: ShipPos[] }
  | { type: 'rematchSent' }
  | { type: 'left' }
  | { type: 'error'; code: string }
  | { type: 'dismissError' }

const freshGame = {
  placed: false,
  myShips: [] as ShipPos[],
  received: {},
  fired: {},
  oppSunk: [] as SunkShip[],
  turn: null,
  lastShot: null,
  gameOver: null,
  rematchOffered: false,
  rematchSent: false,
  opponentGone: false,
} satisfies Partial<GameState>

export const initialState: GameState = {
  conn: 'connecting',
  session: null,
  resuming: false,
  you: null,
  mode: null,
  level: null,
  adjacent: true,
  phase: null,
  opponentNick: null,
  opponentAway: null,
  error: null,
  ...freshGame,
}

function mark(
  board: Record<string, ShotOutcome>,
  r: number,
  c: number,
  result: ShotOutcome,
  sunk?: SunkShip,
): Record<string, ShotOutcome> {
  const next = { ...board, [key(r, c)]: result }
  for (const [sr, sc] of sunk?.cells ?? []) next[key(sr, sc)] = 'sunk'
  return next
}

function toBoard(shots: { r: number; c: number; result: ShotOutcome }[]) {
  return Object.fromEntries(shots.map((s) => [key(s.r, s.c), s.result]))
}

// Messaggi validi anche senza una stanza attiva
const ROOMLESS = new Set<ServerMsg['t']>(['room_joined', 'state', 'error', 'pong'])

function onServer(s: GameState, msg: ServerMsg): GameState {
  // dopo un abbandono il server manda ancora game_over/phase: vanno ignorati
  if (!s.session && !ROOMLESS.has(msg.t)) return s
  switch (msg.t) {
    case 'room_joined':
      return {
        ...s,
        ...freshGame,
        session: { code: msg.code, token: msg.token },
        resuming: false,
        you: msg.you,
        mode: msg.mode,
        level: msg.level,
        adjacent: msg.adjacent,
        opponentNick: msg.opponent_nick,
        opponentAway: null,
        phase: msg.mode === 'pvp' && msg.you === 'A' ? 'waiting' : 'placement',
      }
    case 'opponent_joined':
      return { ...s, opponentNick: msg.nick }
    case 'phase':
      return { ...s, phase: msg.phase }
    case 'placement_ok':
      return { ...s, placed: true }
    case 'shot_result': {
      const lastShot = { by: msg.by, r: msg.r, c: msg.c, result: msg.result }
      if (msg.by === 'you') {
        return {
          ...s,
          lastShot,
          fired: mark(s.fired, msg.r, msg.c, msg.result, msg.sunk),
          oppSunk: msg.sunk ? [...s.oppSunk, msg.sunk] : s.oppSunk,
        }
      }
      return { ...s, lastShot, received: mark(s.received, msg.r, msg.c, msg.result, msg.sunk) }
    }
    case 'turn':
      return { ...s, turn: msg.who }
    case 'game_over':
      return { ...s, gameOver: msg, turn: null, opponentAway: null }
    case 'opponent_disconnected':
      return { ...s, opponentAway: msg.grace_s }
    case 'opponent_reconnected':
      return { ...s, opponentAway: null, opponentGone: false }
    case 'opponent_left':
      return { ...s, opponentGone: true, rematchOffered: false, rematchSent: false }
    case 'rematch_offered':
      return { ...s, rematchOffered: true }
    case 'rematch_start':
      return { ...s, ...freshGame }
    case 'state': {
      let fired: Record<string, ShotOutcome> = toBoard(msg.shots_fired)
      for (const ship of msg.opponent_sunk) fired = mark(fired, ...ship.cells[0], 'sunk', ship)
      return {
        ...s,
        resuming: false,
        you: msg.you,
        mode: msg.mode,
        level: msg.level,
        adjacent: msg.adjacent,
        phase: msg.phase,
        opponentNick: msg.opponent_nick,
        opponentAway: msg.opponent_connected || msg.phase === 'finished' ? null : -1,
        placed: msg.placed,
        myShips: msg.my_ships,
        received: toBoard(msg.shots_received),
        fired,
        oppSunk: msg.opponent_sunk,
        turn: msg.turn,
        lastShot: null,
        gameOver: msg.game_over ?? null,
        rematchOffered: msg.rematch_offered,
        rematchSent: msg.rematch_sent,
        opponentGone: msg.phase === 'finished' && msg.mode === 'pvp' && !msg.opponent_connected,
      }
    }
    case 'error':
      if (msg.code === 'room_not_found' && (s.resuming || s.session)) {
        // la stanza non esiste più (es. riavvio del server): si torna alla lobby
        return { ...s, ...freshGame, session: null, resuming: false, phase: null, error: 'room_gone' }
      }
      if (msg.code === 'invalid_placement') return { ...s, placed: false, myShips: [], error: msg.code }
      return { ...s, error: msg.code }
    default:
      return s
  }
}

export function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'server':
      return onServer(s, a.msg)
    case 'conn':
      return { ...s, conn: a.status }
    case 'resuming':
      return { ...s, resuming: true }
    case 'placeSent':
      return { ...s, myShips: a.ships }
    case 'rematchSent':
      return { ...s, rematchSent: true }
    case 'left':
      return { ...initialState, conn: s.conn }
    case 'error':
      return { ...s, error: a.code }
    case 'dismissError':
      return { ...s, error: null }
  }
}
