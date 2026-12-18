// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { describe, expect, it } from 'vitest'
import { detectLang, dictionaries, translator } from '../i18n'
import { backoffMs, wsUrl } from '../net/socket'
import { canPlace, FLEET, halo, key, label, randomFleet, shipCells, sunkFlags } from './fleet'
import { initialState, reducer, type GameState } from './reducer'
import type { ServerMsg } from './types'

const run = (msgs: ServerMsg[], from: GameState = initialState) =>
  msgs.reduce((s, msg) => reducer(s, { type: 'server', msg }), from)

const joined: ServerMsg = {
  t: 'room_joined',
  code: 'ABCDE',
  token: 'tok',
  you: 'A',
  mode: 'pvp',
  level: null,
  adjacent: false,
  opponent_nick: null,
}

describe('fleet', () => {
  it('calcola le celle', () => {
    expect(shipCells({ size: 3, r: 1, c: 2, horizontal: true })).toEqual([
      [1, 2],
      [1, 3],
      [1, 4],
    ])
    expect(label(0, 9)).toBe('A10')
  })

  it('valida bordi e sovrapposizioni', () => {
    const other = { size: 4, r: 0, c: 0, horizontal: true }
    expect(canPlace({ size: 5, r: 0, c: 6, horizontal: true }, [])).toBe(false)
    expect(canPlace({ size: 5, r: 6, c: 0, horizontal: false }, [])).toBe(false)
    expect(canPlace({ size: 2, r: 0, c: 3, horizontal: false }, [other])).toBe(false)
    expect(canPlace({ size: 2, r: 1, c: 0, horizontal: true }, [other])).toBe(true) // adiacenti ok
  })

  it('disponi a caso produce flotte legali, con e senza navi a contatto', () => {
    for (const adjacent of [true, false]) {
      for (let i = 0; i < 200; i++) {
        const ships = randomFleet(adjacent)
        expect(ships.map((s) => s.size)).toEqual([...FLEET])
        ships.forEach((s, j) => expect(canPlace(s, ships.slice(0, j), adjacent)).toBe(true))
      }
    }
  })

  it('navi a contatto vietate: anche in diagonale', () => {
    const other = { size: 2, r: 0, c: 0, horizontal: true }
    expect(canPlace({ size: 2, r: 1, c: 0, horizontal: true }, [other], false)).toBe(false)
    expect(canPlace({ size: 2, r: 1, c: 2, horizontal: true }, [other], false)).toBe(false)
    expect(canPlace({ size: 2, r: 2, c: 0, horizontal: true }, [other], false)).toBe(true)
    expect(halo([[0, 0]])).toHaveLength(8)
  })

  it('segna affondate le due navi da 3 separatamente', () => {
    expect(sunkFlags([{ size: 3 }])).toEqual([false, false, true, false, false])
    expect(sunkFlags([{ size: 3 }, { size: 2 }, { size: 3 }])).toEqual([
      false,
      false,
      true,
      true,
      true,
    ])
  })
})

describe('reducer', () => {
  it('ciclo PvP: attesa, piazzamento, battaglia, fine', () => {
    let s = run([joined])
    expect(s.phase).toBe('waiting')
    expect(s.adjacent).toBe(false)
    expect(s.session).toEqual({ code: 'ABCDE', token: 'tok' })
    s = run(
      [
        { t: 'opponent_joined', nick: 'Bob' },
        { t: 'phase', phase: 'placement' },
      ],
      s,
    )
    expect(s.opponentNick).toBe('Bob')
    const ships = randomFleet()
    s = reducer(s, { type: 'placeSent', ships })
    s = run(
      [
        { t: 'placement_ok' },
        { t: 'phase', phase: 'battle' },
        { t: 'battle_start', you_first: true },
        { t: 'turn', who: 'you' },
        { t: 'shot_result', by: 'you', r: 0, c: 0, result: 'hit' },
        {
          t: 'shot_result',
          by: 'you',
          r: 0,
          c: 1,
          result: 'sunk',
          sunk: {
            size: 2,
            cells: [
              [0, 0],
              [0, 1],
            ],
          },
        },
        { t: 'shot_result', by: 'opp', r: 5, c: 5, result: 'miss' },
      ],
      s,
    )
    expect(s.placed && s.myShips).toBe(ships)
    expect(s.fired).toEqual({ [key(0, 0)]: 'sunk', [key(0, 1)]: 'sunk' })
    expect(s.received).toEqual({ [key(5, 5)]: 'miss' })
    expect(s.oppSunk).toHaveLength(1)
    s = run([{ t: 'game_over', winner: 'you', reason: 'all_sunk', opponent_ships: [] }], s)
    expect(s.gameOver?.winner).toBe('you')
    expect(s.turn).toBeNull()
    s = run([{ t: 'rematch_offered' }, { t: 'rematch_start' }], s)
    expect(s.gameOver).toBeNull()
    expect(s.fired).toEqual({})
    expect(s.rematchOffered).toBe(false)
  })

  it('ricostruisce lo stato dopo resume', () => {
    const s = run([
      {
        t: 'state',
        code: 'ABCDE',
        you: 'B',
        mode: 'pvp',
        level: null,
        adjacent: true,
        phase: 'battle',
        nick: 'Bob',
        opponent_nick: 'Ada',
        opponent_connected: false,
        placed: true,
        my_ships: [{ size: 2, r: 0, c: 0, horizontal: true }],
        shots_received: [{ r: 0, c: 0, result: 'hit' }],
        shots_fired: [
          { r: 3, c: 3, result: 'miss' },
          { r: 4, c: 4, result: 'sunk' },
        ],
        opponent_sunk: [
          {
            size: 2,
            cells: [
              [4, 3],
              [4, 4],
            ],
          },
        ],
        turn: 'you',
        rematch_offered: false,
        rematch_sent: false,
      },
    ])
    expect(s.phase).toBe('battle')
    expect(s.received[key(0, 0)]).toBe('hit')
    expect(s.fired[key(4, 3)]).toBe('sunk')
    expect(s.opponentAway).not.toBeNull()
    expect(s.turn).toBe('you')
  })

  it('stanza sparita: torna alla lobby e dimentica la sessione', () => {
    let s = run([joined])
    s = reducer(s, { type: 'resuming' })
    s = run([{ t: 'error', code: 'room_not_found', message: '' }], s)
    expect(s.session).toBeNull()
    expect(s.phase).toBeNull()
    expect(s.error).toBe('room_gone')
  })

  it('errore di codice dalla lobby resta un errore normale', () => {
    const s = run([{ t: 'error', code: 'room_not_found', message: '' }])
    expect(s.error).toBe('room_not_found')
  })

  it('dopo un abbandono ignora i messaggi della vecchia stanza', () => {
    let s = reducer(run([joined, { t: 'phase', phase: 'battle' }]), { type: 'left' })
    s = run(
      [
        { t: 'game_over', winner: 'opp', reason: 'resign', opponent_ships: [] },
        { t: 'phase', phase: 'finished' },
      ],
      s,
    )
    expect(s.phase).toBeNull()
    expect(s.gameOver).toBeNull()
  })

  it('rivincita e avversario uscito', () => {
    let s = run([joined, { t: 'game_over', winner: 'you', reason: 'all_sunk', opponent_ships: [] }])
    s = reducer(s, { type: 'rematchSent' })
    expect(s.rematchSent).toBe(true)
    s = run([{ t: 'opponent_left' }], s)
    expect(s.opponentGone).toBe(true)
    expect(s.rematchSent).toBe(false)
    s = run([{ t: 'opponent_reconnected' }, { t: 'rematch_offered' }, { t: 'rematch_start' }], s)
    expect(s.opponentGone || s.rematchOffered || s.rematchSent || s.gameOver !== null).toBe(false)
  })

  it('piazzamento rifiutato', () => {
    let s = reducer(run([joined]), { type: 'placeSent', ships: randomFleet() })
    s = run([{ t: 'error', code: 'invalid_placement', message: '' }], s)
    expect(s.placed).toBe(false)
    expect(s.myShips).toEqual([])
  })
})

describe('rete e lingua', () => {
  it('backoff 1, 2, 4, 8, poi 10 s', () => {
    expect([0, 1, 2, 3, 4, 9].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 10000, 10000])
  })

  it('URL del WebSocket', () => {
    expect(wsUrl({ protocol: 'https:', host: 'x.eu' })).toBe('wss://x.eu/ws')
    expect(wsUrl({ protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/ws')
  })

  it('dizionari con le stesse chiavi', () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.it).sort())
  })

  it('lingua e interpolazione', () => {
    expect(detectLang(null, ['en-US'])).toBe('en')
    expect(detectLang(null, ['de-DE'])).toBe('it')
    expect(detectLang('it', ['en-US'])).toBe('it')
    expect(translator('it')('theirTurn', { nick: 'Bob' })).toBe('Tocca a Bob')
  })
})
