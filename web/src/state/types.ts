// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Tipi del protocollo WebSocket v1 (vedi docs/SPEC.md §6).

export type Cell = [number, number]
export type Who = 'you' | 'opp'
export type Mode = 'pvp' | 'ai'
export type Phase = 'waiting' | 'placement' | 'battle' | 'finished'
export type ShotOutcome = 'miss' | 'hit' | 'sunk'

export interface ShipPos {
  size: number
  r: number
  c: number
  horizontal: boolean
}

export interface SunkShip {
  size: number
  cells: Cell[]
}

export interface Shot {
  r: number
  c: number
  result: ShotOutcome
}

export interface GameOver {
  t: 'game_over'
  winner: Who
  reason: 'all_sunk' | 'resign' | 'timeout'
  opponent_ships: ShipPos[]
}

export type ServerMsg =
  | {
      t: 'room_joined'
      code: string
      token: string
      you: 'A' | 'B'
      mode: Mode
      level: number | null
      adjacent: boolean
      opponent_nick: string | null
    }
  | { t: 'opponent_joined'; nick: string }
  | { t: 'phase'; phase: Phase }
  | { t: 'placement_ok' }
  | { t: 'battle_start'; you_first: boolean }
  | { t: 'shot_result'; by: Who; r: number; c: number; result: ShotOutcome; sunk?: SunkShip }
  | { t: 'turn'; who: Who }
  | GameOver
  | { t: 'opponent_disconnected'; grace_s: number }
  | { t: 'opponent_reconnected' }
  | { t: 'opponent_left' } // a partita finita: rivincita non più possibile
  | {
      t: 'state'
      code: string
      you: 'A' | 'B'
      mode: Mode
      level: number | null
      adjacent: boolean
      phase: Phase
      nick: string
      opponent_nick: string | null
      opponent_connected: boolean
      placed: boolean
      my_ships: ShipPos[]
      shots_received: Shot[]
      shots_fired: Shot[]
      opponent_sunk: SunkShip[]
      turn: Who | null
      rematch_offered: boolean
      rematch_sent: boolean
      game_over?: GameOver
    }
  | { t: 'rematch_offered' }
  | { t: 'rematch_start' }
  | { t: 'error'; code: string; message: string }
  | { t: 'pong' }

export type ClientMsg =
  | { t: 'create_room'; nick: string; mode: Mode; level?: number; adjacent?: boolean }
  | { t: 'join_room'; code: string; nick: string }
  | { t: 'resume'; code: string; token: string }
  | { t: 'place'; ships: ShipPos[] }
  | { t: 'shoot'; r: number; c: number }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'ping' }
