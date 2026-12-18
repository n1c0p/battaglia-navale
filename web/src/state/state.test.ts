// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Test di unità della logica del client (flotta, reducer, rete, lingua), eseguiti con Vitest.
// Non serve un browser né un server: si provano solo funzioni pure.
// describe raggruppa i test, it ne definisce uno, expect verifica un risultato.
import { describe, expect, it } from 'vitest'
import { detectLang, dictionaries, translator } from '../i18n'
import { backoffMs, wsUrl } from '../net/socket'
import { canPlace, FLEET, halo, key, label, randomFleet, shipCells, sunkFlags } from './fleet'
import { initialState, reducer, type GameState } from './reducer'
import type { ServerMsg } from './types'

// Applica in sequenza una lista di messaggi del server allo stato, partendo da `from`
// (di default lo stato iniziale): simula una conversazione col server senza rete.
const run = (msgs: ServerMsg[], from: GameState = initialState) =>
  msgs.reduce((s, msg) => reducer(s, { type: 'server', msg }), from)

// Messaggio tipico di ingresso: stanza PvP creata da noi (giocatore A), navi a contatto
// vietate, avversario non ancora arrivato. Riutilizzato in molti test.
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

// Utilità di piazzamento delle navi (fleet.ts).
describe('fleet', () => {
  // shipCells: una nave orizzontale da 3 in (1, 2) occupa (1,2), (1,3), (1,4);
  // label: la cella in riga 0, colonna 9 si chiama "A10".
  it('calcola le celle', () => {
    expect(shipCells({ size: 3, r: 1, c: 2, horizontal: true })).toEqual([
      [1, 2],
      [1, 3],
      [1, 4],
    ])
    expect(label(0, 9)).toBe('A10')
  })

  // canPlace con contatto ammesso: rifiuta navi che escono dalla griglia o si sovrappongono.
  it('valida bordi e sovrapposizioni', () => {
    // Nave da 4 orizzontale in alto a sinistra: occupa (0,0)..(0,3).
    const other = { size: 4, r: 0, c: 0, horizontal: true }
    // Da 5 in colonna 6, orizzontale: arriverebbe alla colonna 10, fuori griglia.
    expect(canPlace({ size: 5, r: 0, c: 6, horizontal: true }, [])).toBe(false)
    // Da 5 in riga 6, verticale: arriverebbe alla riga 10, fuori griglia.
    expect(canPlace({ size: 5, r: 6, c: 0, horizontal: false }, [])).toBe(false)
    // Verticale da (0,3): la cella (0,3) è già occupata da `other`.
    expect(canPlace({ size: 2, r: 0, c: 3, horizontal: false }, [other])).toBe(false)
    // Subito sotto `other`: si tocca ma non si sovrappone, e il contatto qui è ammesso.
    expect(canPlace({ size: 2, r: 1, c: 0, horizontal: true }, [other])).toBe(true) // adiacenti ok
  })

  // randomFleet: 200 flotte casuali per ciascuna regola devono avere esattamente le navi
  // di FLEET, nell'ordine, e ogni nave deve essere legale rispetto a quelle prima di lei.
  it('disponi a caso produce flotte legali, con e senza navi a contatto', () => {
    for (const adjacent of [true, false]) {
      for (let i = 0; i < 200; i++) {
        const ships = randomFleet(adjacent)
        expect(ships.map((s) => s.size)).toEqual([...FLEET])
        ships.forEach((s, j) => expect(canPlace(s, ships.slice(0, j), adjacent)).toBe(true))
      }
    }
  })

  // canPlace con contatto vietato (terzo argomento false) e halo.
  it('navi a contatto vietate: anche in diagonale', () => {
    // Nave da 2 in (0,0)-(0,1).
    const other = { size: 2, r: 0, c: 0, horizontal: true }
    // Riga sotto, a contatto di lato: vietata.
    expect(canPlace({ size: 2, r: 1, c: 0, horizontal: true }, [other], false)).toBe(false)
    // Da (1,2): tocca (0,1) solo in diagonale, ma è comunque vietata.
    expect(canPlace({ size: 2, r: 1, c: 2, horizontal: true }, [other], false)).toBe(false)
    // Due righe sotto: c'è una riga d'acqua in mezzo, quindi va bene.
    expect(canPlace({ size: 2, r: 2, c: 0, horizontal: true }, [other], false)).toBe(true)
    // L'alone di una singola cella è formato dalle sue 8 vicine (anche fuori griglia).
    expect(halo([[0, 0]])).toHaveLength(8)
  })

  // sunkFlags: una sola affondata da 3 segna solo la prima nave da 3 (indice 2);
  // con due affondate da 3 e una da 2 risultano affondate le ultime tre navi.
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

// Evoluzione dello stato in risposta ai messaggi del server e alle azioni dell'utente.
describe('reducer', () => {
  // Una partita completa tra due umani, dall'ingresso alla rivincita.
  it('ciclo PvP: attesa, piazzamento, battaglia, fine', () => {
    // Ingresso come A in PvP: si aspetta l'avversario, con la regola e la sessione salvate.
    let s = run([joined])
    expect(s.phase).toBe('waiting')
    expect(s.adjacent).toBe(false)
    expect(s.session).toEqual({ code: 'ABCDE', token: 'tok' })
    // Arriva Bob e si passa al piazzamento.
    s = run(
      [
        { t: 'opponent_joined', nick: 'Bob' },
        { t: 'phase', phase: 'placement' },
      ],
      s,
    )
    expect(s.opponentNick).toBe('Bob')
    // Inviamo una flotta casuale: il reducer la mostra subito.
    const ships = randomFleet()
    s = reducer(s, { type: 'placeSent', ships })
    // Conferma, battaglia, un nostro colpo a segno, poi l'affondamento di una nave da 2
    // (con le sue celle) e infine un colpo a vuoto dell'avversario.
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
    // Disposizione accettata e navi mostrate sono proprio quelle inviate (stesso oggetto).
    expect(s.placed && s.myShips).toBe(ships)
    // Entrambe le celle della nave affondata risultano 'sunk', anche quella prima 'hit'.
    expect(s.fired).toEqual({ [key(0, 0)]: 'sunk', [key(0, 1)]: 'sunk' })
    // Il colpo avversario finisce sulla nostra griglia.
    expect(s.received).toEqual({ [key(5, 5)]: 'miss' })
    // Una nave avversaria affondata.
    expect(s.oppSunk).toHaveLength(1)
    // Vittoria: esito salvato e nessuno ha più il turno.
    s = run([{ t: 'game_over', winner: 'you', reason: 'all_sunk', opponent_ships: [] }], s)
    expect(s.gameOver?.winner).toBe('you')
    expect(s.turn).toBeNull()
    // Rivincita: la partita riparte pulita (niente esito, niente colpi, niente proposta).
    s = run([{ t: 'rematch_offered' }, { t: 'rematch_start' }], s)
    expect(s.gameOver).toBeNull()
    expect(s.fired).toEqual({})
    expect(s.rematchOffered).toBe(false)
  })

  // L'istantanea `state` (risposta a resume) deve ricostruire tutto lo stato da sola,
  // partendo dallo stato iniziale, come dopo un ricaricamento della pagina.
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
    // Fase e colpi ricevuti ripristinati.
    expect(s.phase).toBe('battle')
    expect(s.received[key(0, 0)]).toBe('hit')
    // (4,3) non era nei colpi sparati con esito 'sunk': lo diventa perché fa parte della
    // nave affondata, che viene colorata per intero.
    expect(s.fired[key(4, 3)]).toBe('sunk')
    // Avversario non collegato durante la battaglia: va mostrato come assente.
    expect(s.opponentAway).not.toBeNull()
    expect(s.turn).toBe('you')
  })

  // room_not_found durante una ripresa = la stanza non c'è più (es. server riavviato):
  // si torna in lobby, si cancella la sessione e si mostra 'room_gone'.
  it('stanza sparita: torna alla lobby e dimentica la sessione', () => {
    let s = run([joined])
    s = reducer(s, { type: 'resuming' })
    s = run([{ t: 'error', code: 'room_not_found', message: '' }], s)
    expect(s.session).toBeNull()
    expect(s.phase).toBeNull()
    expect(s.error).toBe('room_gone')
  })

  // Lo stesso errore dalla lobby (nessuna sessione) è solo un codice stanza sbagliato.
  it('errore di codice dalla lobby resta un errore normale', () => {
    const s = run([{ t: 'error', code: 'room_not_found', message: '' }])
    expect(s.error).toBe('room_not_found')
  })

  // Dopo 'left' il server può ancora inviare game_over/phase della vecchia stanza:
  // devono essere ignorati, restando in lobby.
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

  // Richiesta di rivincita, poi uscita dell'avversario (che annulla la richiesta), poi
  // ritorno e rivincita effettiva: alla fine tutti i flag devono essere azzerati.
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

  // invalid_placement: le navi mostrate in anticipo vengono tolte e si torna a piazzare.
  it('piazzamento rifiutato', () => {
    let s = reducer(run([joined]), { type: 'placeSent', ships: randomFleet() })
    s = run([{ t: 'error', code: 'invalid_placement', message: '' }], s)
    expect(s.placed).toBe(false)
    expect(s.myShips).toEqual([])
  })
})

// Funzioni di socket.ts e i18n.
describe('rete e lingua', () => {
  // L'attesa raddoppia a ogni tentativo e si ferma al tetto di 10 s.
  it('backoff 1, 2, 4, 8, poi 10 s', () => {
    expect([0, 1, 2, 3, 4, 9].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 10000, 10000])
  })

  // Pagina HTTPS → wss, pagina HTTP → ws; host (e porta) restano quelli della pagina.
  it('URL del WebSocket', () => {
    expect(wsUrl({ protocol: 'https:', host: 'x.eu' })).toBe('wss://x.eu/ws')
    expect(wsUrl({ protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/ws')
  })

  // Italiano e inglese devono avere esattamente le stesse chiavi: nessun testo mancante.
  it('dizionari con le stesse chiavi', () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.it).sort())
  })

  // detectLang: browser inglese → en; lingua non supportata → it; la scelta salvata vince
  // sul browser. translator: il segnaposto {nick} viene sostituito dal valore dato.
  it('lingua e interpolazione', () => {
    expect(detectLang(null, ['en-US'])).toBe('en')
    expect(detectLang(null, ['de-DE'])).toBe('it')
    expect(detectLang('it', ['en-US'])).toBe('it')
    expect(translator('it')('theirTurn', { nick: 'Bob' })).toBe('Tocca a Bob')
  })
})
