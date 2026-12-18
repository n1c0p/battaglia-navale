// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Tipi del protocollo WebSocket v1 (vedi docs/SPEC.md §6).
// Ogni messaggio è un oggetto JSON con un campo `t` (tipo) che fa da discriminante:
// TypeScript, controllando `msg.t`, capisce da solo quali altri campi sono presenti.
// Questi tipi devono restare allineati ai modelli pydantic del server.

// Una cella della griglia come coppia [riga, colonna], entrambe da 0 a 9.
export type Cell = [number, number]
// Chi ha compiuto un'azione, visto da questo client: io ('you') o l'avversario ('opp').
export type Who = 'you' | 'opp'
// Modalità della stanza: due giocatori umani ('pvp') oppure contro il computer ('ai').
export type Mode = 'pvp' | 'ai'
// Fasi della partita, nell'ordine in cui si susseguono:
// 'waiting' = si aspetta il secondo giocatore, 'placement' = si dispongono le navi,
// 'battle' = si spara a turno, 'finished' = partita conclusa.
export type Phase = 'waiting' | 'placement' | 'battle' | 'finished'
// Esito di un colpo: acqua ('miss'), colpito ('hit') o colpito e affondato ('sunk').
export type ShotOutcome = 'miss' | 'hit' | 'sunk'

// Posizione di una nave sulla griglia, così come viaggia nel protocollo.
export interface ShipPos {
  // Lunghezza della nave in celle (5, 4, 3 o 2).
  size: number
  // Riga della prima cella (quella più in alto o più a sinistra).
  r: number
  // Colonna della prima cella.
  c: number
  // true = la nave si estende verso destra; false = si estende verso il basso.
  horizontal: boolean
}

// Una nave affondata: il server rivela la dimensione e tutte le celle che occupava.
export interface SunkShip {
  // Lunghezza della nave affondata.
  size: number
  // Elenco completo delle celle della nave, utile per colorarle tutte come affondate.
  cells: Cell[]
}

// Un colpo già sparato, usato nell'istantanea `state` inviata dopo una ripresa (resume).
export interface Shot {
  // Riga del colpo.
  r: number
  // Colonna del colpo.
  c: number
  // Esito del colpo.
  result: ShotOutcome
}

// Messaggio di fine partita. È definito a parte perché compare sia da solo
// sia annidato nell'istantanea `state` (campo `game_over`).
export interface GameOver {
  // Discriminante del messaggio.
  t: 'game_over'
  // Chi ha vinto, visto da questo client.
  winner: Who
  // Motivo: tutte le navi affondate, abbandono dell'avversario o tempo di grazia scaduto.
  reason: 'all_sunk' | 'resign' | 'timeout'
  // Navi dell'avversario, rivelate a fine partita per mostrare dov'erano.
  opponent_ships: ShipPos[]
}

// Tutti i messaggi che il server può inviare al client (server → client).
// È un'unione discriminata: ogni ramo ha un valore diverso di `t`.
export type ServerMsg =
  // Conferma di ingresso in una stanza (dopo create_room o join_room).
  | {
      t: 'room_joined'
      // Codice della stanza da condividere con l'avversario.
      code: string
      // Token segreto per riprendere la partita dopo una disconnessione.
      token: string
      // Quale giocatore sei: 'A' ha creato la stanza, 'B' è entrato dopo.
      you: 'A' | 'B'
      // Modalità della stanza.
      mode: Mode
      // Livello di difficoltà dell'IA; null nelle partite tra umani.
      level: number | null
      // Regola della stanza: true se le navi possono toccarsi.
      adjacent: boolean
      // Nome dell'avversario se già presente, altrimenti null.
      opponent_nick: string | null
    }
  // L'avversario è entrato nella stanza: ne riceviamo il nome.
  | { t: 'opponent_joined'; nick: string }
  // La partita è passata a una nuova fase.
  | { t: 'phase'; phase: Phase }
  // Il server ha accettato la disposizione delle nostre navi.
  | { t: 'placement_ok' }
  // Inizia la battaglia; `you_first` dice se il primo colpo spetta a noi.
  | { t: 'battle_start'; you_first: boolean }
  // Esito di un colpo, sparato da noi o dall'avversario (`by`), nella cella (r, c).
  // `sunk` è presente solo se il colpo ha affondato una nave e ne elenca le celle.
  | { t: 'shot_result'; by: Who; r: number; c: number; result: ShotOutcome; sunk?: SunkShip }
  // Cambio di turno: indica chi deve sparare adesso.
  | { t: 'turn'; who: Who }
  // Fine partita (vedi l'interfaccia GameOver sopra).
  | GameOver
  // L'avversario ha perso la connessione; ha `grace_s` secondi per tornare.
  | { t: 'opponent_disconnected'; grace_s: number }
  // L'avversario si è riconnesso in tempo.
  | { t: 'opponent_reconnected' }
  | { t: 'opponent_left' } // a partita finita: rivincita non più possibile
  // Istantanea completa della partita, inviata in risposta a `resume`:
  // permette al client di ricostruire tutto lo stato dopo una riconnessione o un ricaricamento.
  | {
      t: 'state'
      // Codice della stanza.
      code: string
      // Quale giocatore sei ('A' o 'B').
      you: 'A' | 'B'
      // Modalità della stanza.
      mode: Mode
      // Livello dell'IA, o null tra umani.
      level: number | null
      // Regola delle navi a contatto.
      adjacent: boolean
      // Fase corrente.
      phase: Phase
      // Il tuo nome.
      nick: string
      // Nome dell'avversario, se c'è.
      opponent_nick: string | null
      // Se l'avversario è collegato in questo momento.
      opponent_connected: boolean
      // Se hai già inviato una disposizione accettata.
      placed: boolean
      // Le tue navi (vuoto se non le hai ancora piazzate).
      my_ships: ShipPos[]
      // Colpi che l'avversario ha sparato sulla tua griglia.
      shots_received: Shot[]
      // Colpi che tu hai sparato sulla griglia avversaria.
      shots_fired: Shot[]
      // Navi avversarie che hai già affondato, con le loro celle.
      opponent_sunk: SunkShip[]
      // A chi tocca sparare; null fuori dalla battaglia.
      turn: Who | null
      // Se l'avversario ti ha proposto la rivincita.
      rematch_offered: boolean
      // Se tu hai già chiesto la rivincita.
      rematch_sent: boolean
      // Presente solo se la partita è finita: lo stesso contenuto del messaggio game_over.
      game_over?: GameOver
    }
  // L'avversario propone la rivincita.
  | { t: 'rematch_offered' }
  // Entrambi hanno accettato: inizia una nuova partita nella stessa stanza.
  | { t: 'rematch_start' }
  // Errore: `code` è un codice stabile (tradotto dal client), `message` un testo per debug.
  | { t: 'error'; code: string; message: string }
  // Risposta al nostro `ping` di heartbeat.
  | { t: 'pong' }

// Tutti i messaggi che il client può inviare al server (client → server).
export type ClientMsg =
  // Crea una nuova stanza: nome del giocatore, modalità, livello IA e regola del contatto
  // (gli ultimi due facoltativi: se mancano il server usa i suoi valori predefiniti).
  | { t: 'create_room'; nick: string; mode: Mode; level?: number; adjacent?: boolean }
  // Entra in una stanza esistente usando il codice ricevuto da chi l'ha creata.
  | { t: 'join_room'; code: string; nick: string }
  // Riprende una partita dopo una disconnessione, provando l'identità col token.
  | { t: 'resume'; code: string; token: string }
  // Invia la disposizione completa della flotta.
  | { t: 'place'; ships: ShipPos[] }
  // Spara nella cella (r, c) della griglia avversaria.
  | { t: 'shoot'; r: number; c: number }
  // Chiede (o accetta) la rivincita.
  | { t: 'rematch' }
  // Abbandona la stanza.
  | { t: 'leave' }
  // Heartbeat: tiene viva la connessione attraverso i proxy.
  | { t: 'ping' }
