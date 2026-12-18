// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Stato del client: un solo useReducer alimentato dai messaggi del server.
// Il reducer è una funzione pura (stato, azione) → nuovo stato: non modifica mai lo stato
// ricevuto ma ne restituisce una copia aggiornata, come richiede React.

// `key` trasforma (r, c) nella chiave "r,c" usata per le griglie dei colpi.
import { key } from './fleet'
// Solo tipi: spariscono nella compilazione e non pesano sul bundle.
import type { GameOver, Mode, Phase, ServerMsg, ShipPos, ShotOutcome, SunkShip, Who } from './types'

// Sessione di gioco: ciò che serve per riprendere la partita dopo una disconnessione.
export interface Session {
  // Codice della stanza.
  code: string
  // Token segreto assegnato dal server in room_joined.
  token: string
}

// Stato della connessione WebSocket: in apertura, aperta, oppure caduta e in riconnessione.
export type ConnStatus = 'connecting' | 'open' | 'reconnecting'

// Tutto lo stato dell'applicazione.
export interface GameState {
  // Stato della connessione, per mostrare avvisi all'utente.
  conn: ConnStatus
  // Stanza in cui siamo; null quando siamo nella lobby.
  session: Session | null
  // true mentre aspettiamo la risposta a un `resume` (ripresa della partita).
  resuming: boolean
  // Quale giocatore siamo ('A' o 'B'); null fuori da una stanza.
  you: 'A' | 'B' | null
  // Modalità della stanza; null fuori da una stanza.
  mode: Mode | null
  // Livello dell'IA; null tra umani o fuori da una stanza.
  level: number | null
  adjacent: boolean // regola della stanza: navi a contatto ammesse
  phase: Phase | null // null = lobby
  // Nome dell'avversario, se noto.
  opponentNick: string | null
  opponentAway: number | null // secondi di grazia, se l'avversario è disconnesso
  opponentGone: boolean // ha lasciato la partita finita
  // true quando il server ha accettato la nostra disposizione.
  placed: boolean
  // Le nostre navi.
  myShips: ShipPos[]
  received: Record<string, ShotOutcome> // colpi subiti
  fired: Record<string, ShotOutcome> // colpi sparati
  // Navi avversarie affondate, nell'ordine in cui sono cadute.
  oppSunk: SunkShip[]
  // A chi tocca sparare; null fuori dalla battaglia.
  turn: Who | null
  // Ultimo colpo (nostro o avversario), per evidenziarlo e suonare l'effetto giusto.
  lastShot: { by: Who; r: number; c: number; result: ShotOutcome } | null
  // Messaggio di fine partita; null finché la partita è in corso.
  gameOver: GameOver | null
  // L'avversario ci ha proposto la rivincita.
  rematchOffered: boolean
  // Noi abbiamo chiesto la rivincita.
  rematchSent: boolean
  error: string | null // codice d'errore da mostrare
}

// Azioni accettate dal reducer.
export type Action =
  // Un messaggio arrivato dal server.
  | { type: 'server'; msg: ServerMsg }
  // Cambio di stato della connessione (aperta, caduta...).
  | { type: 'conn'; status: ConnStatus }
  // Abbiamo inviato `resume`: siamo in attesa dell'istantanea della partita.
  | { type: 'resuming' }
  // Abbiamo inviato la disposizione: la mostriamo subito, in attesa di conferma.
  | { type: 'placeSent'; ships: ShipPos[] }
  // Abbiamo chiesto la rivincita.
  | { type: 'rematchSent' }
  // Abbiamo lasciato la stanza: si torna alla lobby.
  | { type: 'left' }
  // Errore generato dal client stesso (non dal server).
  | { type: 'error'; code: string }
  // L'utente ha chiuso il messaggio d'errore.
  | { type: 'dismissError' }

// Valori di una partita "pulita": usati all'avvio, all'ingresso in una stanza, alla
// rivincita e quando si torna in lobby. Tenerli in un unico oggetto evita di dimenticarne
// qualcuno. `satisfies` controlla che i campi esistano in GameState senza cambiarne il tipo.
const freshGame = {
  placed: false,
  // `as ShipPos[]` serve perché un array vuoto da solo verrebbe tipizzato come never[].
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

// Stato iniziale dell'app: in connessione, nella lobby, nessuna stanza.
export const initialState: GameState = {
  conn: 'connecting',
  session: null,
  resuming: false,
  you: null,
  mode: null,
  level: null,
  // Per default il contatto tra navi è ammesso (stessa regola predefinita del server).
  adjacent: true,
  phase: null,
  opponentNick: null,
  opponentAway: null,
  error: null,
  // Tutti i campi della partita ai loro valori iniziali.
  ...freshGame,
}

/** Copia della griglia `board` con il colpo in (r, c) registrato; se il colpo ha
 * affondato una nave, tutte le sue celle diventano 'sunk'. */
function mark(
  board: Record<string, ShotOutcome>,
  r: number,
  c: number,
  result: ShotOutcome,
  sunk?: SunkShip,
): Record<string, ShotOutcome> {
  // Nuovo oggetto (lo stato non va mai modificato sul posto) con la cella colpita.
  const next = { ...board, [key(r, c)]: result }
  // Se c'è una nave affondata, ne marca ogni cella; `?? []` gestisce il caso senza nave.
  for (const [sr, sc] of sunk?.cells ?? []) next[key(sr, sc)] = 'sunk'
  return next
}

/** Converte un elenco di colpi in una griglia { "r,c": esito }. */
function toBoard(shots: { r: number; c: number; result: ShotOutcome }[]) {
  // Ogni colpo diventa la coppia [chiave, esito]; fromEntries ne fa un oggetto.
  return Object.fromEntries(shots.map((s) => [key(s.r, s.c), s.result]))
}

// Messaggi validi anche senza una stanza attiva
// (ingresso in stanza, istantanea dopo resume, errori e risposta all'heartbeat).
const ROOMLESS = new Set<ServerMsg['t']>(['room_joined', 'state', 'error', 'pong'])

/** Applica un messaggio del server allo stato. */
function onServer(s: GameState, msg: ServerMsg): GameState {
  // dopo un abbandono il server manda ancora game_over/phase: vanno ignorati
  // (non avendo più una sessione, apparterrebbero alla vecchia stanza e ci riporterebbero
  // in una partita che abbiamo lasciato).
  if (!s.session && !ROOMLESS.has(msg.t)) return s
  // Un ramo per ogni tipo di messaggio.
  switch (msg.t) {
    // Siamo entrati in una stanza (creata da noi o raggiunta con un codice).
    case 'room_joined':
      return {
        ...s,
        // Si parte da una partita pulita, cancellando eventuali resti della precedente.
        ...freshGame,
        // Salviamo codice e token per poter riprendere la partita in seguito.
        session: { code: msg.code, token: msg.token },
        // Se stavamo riprendendo, non è più così.
        resuming: false,
        // Dati della stanza ricevuti dal server.
        you: msg.you,
        mode: msg.mode,
        level: msg.level,
        adjacent: msg.adjacent,
        opponentNick: msg.opponent_nick,
        opponentAway: null,
        // Chi crea una stanza PvP (giocatore A) deve aspettare l'avversario; contro l'IA,
        // o entrando come B, l'avversario c'è già e si passa subito al piazzamento.
        phase: msg.mode === 'pvp' && msg.you === 'A' ? 'waiting' : 'placement',
      }
    // È arrivato l'avversario: ne mostriamo il nome.
    case 'opponent_joined':
      return { ...s, opponentNick: msg.nick }
    // Il server ha cambiato fase: lo stato segue.
    case 'phase':
      return { ...s, phase: msg.phase }
    // Disposizione accettata: si attende l'avversario o l'inizio della battaglia.
    case 'placement_ok':
      return { ...s, placed: true }
    // Esito di un colpo. Le graffe creano un blocco per poter dichiarare `const`.
    case 'shot_result': {
      // L'ultimo colpo, chiunque l'abbia sparato.
      const lastShot = { by: msg.by, r: msg.r, c: msg.c, result: msg.result }
      // Colpo nostro: aggiorna la griglia dell'avversario ("fired").
      if (msg.by === 'you') {
        return {
          ...s,
          lastShot,
          fired: mark(s.fired, msg.r, msg.c, msg.result, msg.sunk),
          // Se abbiamo affondato una nave la aggiungiamo all'elenco, altrimenti invariato.
          oppSunk: msg.sunk ? [...s.oppSunk, msg.sunk] : s.oppSunk,
        }
      }
      // Colpo avversario: aggiorna la nostra griglia ("received").
      return { ...s, lastShot, received: mark(s.received, msg.r, msg.c, msg.result, msg.sunk) }
    }
    // Cambio di turno.
    case 'turn':
      return { ...s, turn: msg.who }
    // Fine partita: salviamo l'esito, nessuno ha più il turno e non mostriamo più
    // l'avviso di avversario disconnesso (non c'è più nulla da aspettare).
    case 'game_over':
      return { ...s, gameOver: msg, turn: null, opponentAway: null }
    // L'avversario è caduto: memorizziamo i secondi di grazia per il conto alla rovescia.
    case 'opponent_disconnected':
      return { ...s, opponentAway: msg.grace_s }
    // L'avversario è tornato: via gli avvisi.
    case 'opponent_reconnected':
      return { ...s, opponentAway: null, opponentGone: false }
    // L'avversario ha lasciato la partita finita: la rivincita non è più possibile,
    // quindi si annullano sia la sua proposta sia la nostra richiesta.
    case 'opponent_left':
      return { ...s, opponentGone: true, rematchOffered: false, rematchSent: false }
    // L'avversario propone la rivincita.
    case 'rematch_offered':
      return { ...s, rematchOffered: true }
    // Rivincita accettata da entrambi: si azzera la partita restando nella stanza.
    case 'rematch_start':
      return { ...s, ...freshGame }
    // Istantanea completa dopo un `resume`: si ricostruisce tutto lo stato da zero.
    case 'state': {
      // Griglia dei colpi sparati, a partire dall'elenco del server.
      let fired: Record<string, ShotOutcome> = toBoard(msg.shots_fired)
      // Il server segna 'sunk' solo il colpo che ha affondato la nave: per colorare
      // l'intera nave affondata ne marchiamo tutte le celle. `...ship.cells[0]` passa
      // una cella qualsiasi della nave come (r, c), già 'sunk' anch'essa.
      for (const ship of msg.opponent_sunk) fired = mark(fired, ...ship.cells[0], 'sunk', ship)
      return {
        ...s,
        // La ripresa è riuscita.
        resuming: false,
        // Dati della stanza.
        you: msg.you,
        mode: msg.mode,
        level: msg.level,
        adjacent: msg.adjacent,
        phase: msg.phase,
        opponentNick: msg.opponent_nick,
        // Avversario non collegato durante la partita: -1 significa "assente, secondi di
        // grazia sconosciuti" (l'istantanea non li riporta). A partita finita non serve avviso.
        opponentAway: msg.opponent_connected || msg.phase === 'finished' ? null : -1,
        // Le nostre navi e i colpi ricevuti.
        placed: msg.placed,
        myShips: msg.my_ships,
        received: toBoard(msg.shots_received),
        // I colpi sparati, con le navi affondate complete.
        fired,
        oppSunk: msg.opponent_sunk,
        turn: msg.turn,
        // Dopo una ripresa non c'è un "ultimo colpo" da evidenziare.
        lastShot: null,
        // Esito della partita, se già finita.
        gameOver: msg.game_over ?? null,
        // Stato della rivincita.
        rematchOffered: msg.rematch_offered,
        rematchSent: msg.rematch_sent,
        // In PvP, a partita finita, un avversario non collegato se n'è andato davvero:
        // la rivincita non è più possibile.
        opponentGone: msg.phase === 'finished' && msg.mode === 'pvp' && !msg.opponent_connected,
      }
    }
    // Errore inviato dal server.
    case 'error':
      // room_not_found mentre stiamo riprendendo (o siamo già in una stanza) non è un
      // codice sbagliato digitato dall'utente: la stanza è sparita dal server.
      if (msg.code === 'room_not_found' && (s.resuming || s.session)) {
        // la stanza non esiste più (es. riavvio del server): si torna alla lobby
        // dimenticando la sessione, così non si riprova a riprenderla all'infinito.
        return { ...s, ...freshGame, session: null, resuming: false, phase: null, error: 'room_gone' }
      }
      // Disposizione rifiutata: si tolgono le navi mostrate in anticipo e si torna a piazzare.
      if (msg.code === 'invalid_placement') return { ...s, placed: false, myShips: [], error: msg.code }
      // Qualsiasi altro errore: lo si mostra e basta.
      return { ...s, error: msg.code }
    // Messaggi senza effetto sullo stato (es. pong, battle_start: il turno arriva con `turn`).
    default:
      return s
  }
}

/** Reducer principale, da passare a useReducer. */
export function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    // Messaggio del server: lo gestisce onServer.
    case 'server':
      return onServer(s, a.msg)
    // Aggiorna lo stato della connessione.
    case 'conn':
      return { ...s, conn: a.status }
    // Abbiamo inviato `resume`: lo ricordiamo per interpretare bene un eventuale errore.
    case 'resuming':
      return { ...s, resuming: true }
    // Mostra subito le navi inviate, senza aspettare la conferma del server.
    case 'placeSent':
      return { ...s, myShips: a.ships }
    // Abbiamo chiesto la rivincita.
    case 'rematchSent':
      return { ...s, rematchSent: true }
    // Uscita dalla stanza: si riparte dallo stato iniziale, conservando solo lo stato
    // della connessione (il socket resta aperto). Senza sessione, i messaggi in ritardo
    // della vecchia stanza verranno ignorati da onServer.
    case 'left':
      return { ...initialState, conn: s.conn }
    // Errore generato dal client.
    case 'error':
      return { ...s, error: a.code }
    // Chiusura del messaggio d'errore.
    case 'dismissError':
      return { ...s, error: null }
  }
}
