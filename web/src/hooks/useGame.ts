// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Hook di React usati qui:
// - useReducer: stato complesso aggiornato da "azioni" passate a una funzione pura (il reducer);
// - useState: stato semplice (un valore e la funzione per cambiarlo);
// - useRef: una "scatola" mutabile che sopravvive ai rendering senza provocarne di nuovi;
// - useEffect: codice eseguito dopo il rendering, per parlare col mondo esterno (rete, storage);
// - useCallback: memorizza una funzione così che resti la stessa tra un rendering e l'altro.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
// Lettura/scrittura di nick e token di sessione nel browser, e codice d'invito letto dall'URL.
import { inviteFromPath, loadNick, loadSession, saveNick, saveSession } from '../lib/storage'
// GameSocket: WebSocket con riconnessione automatica e heartbeat; wsUrl: indirizzo del server.
import { GameSocket, wsUrl } from '../net/socket'
// Stato iniziale della partita e reducer che calcola il nuovo stato a partire da un'azione.
import { initialState, reducer } from '../state/reducer'
// Tipi: messaggi che il client può inviare al server e posizione di una nave.
import type { ClientMsg, ShipPos } from '../state/types'

// Dopo quanti millisecondi (6 secondi) un messaggio d'errore sparisce da solo.
const ERROR_TIMEOUT_MS = 6000

/**
 * Stato della partita, connessione al server e azioni del giocatore.
 *
 * È il "cervello" del client: apre la connessione WebSocket, ci tiene dentro lo stato ricevuto
 * dal server (che è autoritativo e l'unico a conoscere le griglie), e offre le azioni che le
 * schermate chiamano quando il giocatore fa qualcosa.
 *
 * @returns un oggetto con:
 *  - `state`: stato della partita (fase, griglie note, turno, errori, connessione...)
 *  - `nick` / `setNick`: soprannome digitato nella lobby e funzione per cambiarlo
 *  - `invite`: codice stanza preso dal link /r/CODICE, oppure null
 *  - `replaced`: true se la partita è stata ripresa in un'altra scheda (questa è ferma)
 *  - `actions`: funzioni da chiamare per giocare (creare/entrare, piazzare, sparare...)
 */
export function useGame() {
  // useReducer con "inizializzazione pigra": il terzo argomento è una funzione che React chiama
  // una volta sola, al primo rendering, ricevendo initialState. Così loadSession() (che legge
  // localStorage) non viene rieseguita a ogni rendering. Il risultato è lo stato iniziale più
  // l'eventuale sessione salvata, che servirà per riprendere la partita.
  // `state` è lo stato corrente; `dispatch` invia un'azione al reducer per aggiornarlo.
  const [state, dispatch] = useReducer(reducer, initialState, (s) => ({
    // Copia tutti i campi dello stato iniziale...
    ...s,
    // ...e sostituisce la sessione con quella letta dal browser (o null se non c'è).
    session: loadSession(),
  }))
  // Nick: useState con inizializzazione pigra. Passando la funzione loadNick (non chiamandola)
  // React la esegue solo al primo rendering per ottenere il valore iniziale.
  const [nick, setNick] = useState(loadNick)
  // Codice d'invito letto una volta sola dall'indirizzo della pagina (/r/CODICE), o null.
  const [invite, setInvite] = useState(inviteFromPath)
  // Diventa true quando un'altra scheda riprende la stessa partita (chiusura con codice 4000).
  const [replaced, setReplaced] = useState(false)
  // Riferimento al socket aperto. Con useRef il valore resta uguale tra i rendering e
  // cambiarlo non fa ridisegnare nulla: è il posto giusto per un oggetto "di servizio".
  const socket = useRef<GameSocket | null>(null)

  // Ogni volta che la sessione cambia (nuova stanza, partita lasciata) la salva nel browser,
  // o la cancella se è null. Dipendenza: solo state.session, non il resto dello stato.
  useEffect(() => saveSession(state.session), [state.session])

  // Invia un messaggio al server. Restituisce true se è partito, false se il socket non è
  // aperto ("?." evita l'errore se socket.current è null; "?? false" copre quel caso).
  // useCallback con dipendenze vuote []: la funzione viene creata una volta e resta sempre
  // la stessa, così chi la usa come dipendenza non viene rieseguito senza motivo.
  const send = useCallback((msg: ClientMsg) => socket.current?.send(msg) ?? false, [])

  // All'apertura (e a ogni riconnessione): riprendi la partita salvata o entra dal link.
  // Problema: onOpen deve essere stabile (se cambiasse, l'effetto più sotto chiuderebbe e
  // riaprirebbe il socket), ma deve anche leggere i valori più recenti di stato, nick e invito.
  // Soluzione: una ref che contiene sempre gli ultimi valori, letta dentro la callback.
  const latest = useRef({ state, nick, invite })
  // Effetto senza array di dipendenze: gira dopo OGNI rendering e aggiorna la ref con i
  // valori appena calcolati, così latest.current è sempre aggiornato.
  useEffect(() => {
    latest.current = { state, nick, invite }
  })
  // Callback chiamata quando la connessione si (ri)apre. Dipende solo da send, che è stabile,
  // quindi anche onOpen resta la stessa funzione per tutta la vita del componente.
  const onOpen = useCallback(() => {
    // Legge i valori più recenti dalla ref, rinominandoli in s, n e code per brevità.
    const { state: s, nick: n, invite: code } = latest.current
    // Caso 1: c'è una sessione salvata e non c'è un invito, oppure l'invito è per la stessa
    // stanza della sessione: si riprende la partita in corso.
    if (s.session && (!code || code === s.session.code)) {
      // Segna nello stato che stiamo riprendendo (la lobby disabilita i pulsanti nel frattempo).
      dispatch({ type: 'resuming' })
      // Manda al server il messaggio resume con codice stanza e token della sessione salvata
      // (lo spread "...s.session" copia i campi code e token dentro il messaggio).
      send({ t: 'resume', ...s.session })
      // Caso 2: pagina aperta da un link d'invito, c'è un nick salvato non vuoto e nessuna
      // sessione: si entra direttamente nella stanza dell'invito.
    } else if (code && n.trim() && !s.session) {
      // Messaggio join_room con il codice della stanza e il nick senza spazi ai lati.
      send({ t: 'join_room', code, nick: n.trim() })
    }
    // Negli altri casi non si fa nulla: l'utente resta nella lobby e sceglie cosa fare.
  }, [send])

  // Effetto che crea la connessione al server al montaggio del componente.
  useEffect(() => {
    // Crea il socket verso l'indirizzo calcolato da wsUrl() e gli passa i gestori degli eventi.
    const s = new GameSocket(wsUrl(), {
      // Ogni messaggio dal server diventa un'azione 'server' per il reducer, che aggiorna lo stato.
      onMessage: (msg) => dispatch({ type: 'server', msg }),
      // Connessione aperta (anche dopo una riconnessione):
      onOpen: () => {
        // registra nello stato che la connessione è aperta...
        dispatch({ type: 'conn', status: 'open' })
        // ...e decide se riprendere la partita o entrare dall'invito.
        onOpen()
      },
      // Connessione caduta: GameSocket ritenterà da solo; intanto lo stato mostra il banner.
      onDown: () => dispatch({ type: 'conn', status: 'reconnecting' }),
      // Un'altra scheda ha ripreso la partita: niente riconnessione, si mostra l'overlay.
      onReplaced: () => setReplaced(true),
    })
    // Salva il socket nella ref così che send() possa usarlo.
    socket.current = s
    // Funzione di "pulizia": React la chiama quando il componente viene smontato (o prima di
    // rieseguire l'effetto). Chiude il socket e ferma riconnessioni e heartbeat.
    return () => s.close()
    // Dipende da onOpen, che è stabile: in pratica l'effetto gira una volta sola.
    // (In sviluppo StrictMode lo esegue due volte: la pulizia chiude il primo socket.)
  }, [onOpen])

  // Messaggi d'errore: spariscono da soli
  useEffect(() => {
    // Nessun errore da mostrare: niente timer.
    if (!state.error) return
    // Dopo ERROR_TIMEOUT_MS millisecondi cancella l'errore dallo stato (il toast sparisce).
    const id = window.setTimeout(() => dispatch({ type: 'dismissError' }), ERROR_TIMEOUT_MS)
    // Pulizia: se l'errore cambia o viene chiuso a mano prima dello scadere, il vecchio timer
    // viene annullato, così ogni nuovo errore resta visibile per 6 secondi pieni.
    return () => window.clearTimeout(id)
    // Si riesegue a ogni nuovo errore.
  }, [state.error])

  // Prende il nick digitato, toglie gli spazi ai lati, lo salva nel browser (per la prossima
  // visita o per entrare da un invito) e lo restituisce pronto da mettere nel messaggio.
  function rememberNick() {
    // Nick ripulito dagli spazi iniziali e finali.
    const n = nick.trim()
    // Salvataggio in localStorage.
    saveNick(n)
    // Il valore ripulito, usato dalle azioni qui sotto.
    return n
  }

  // Azioni del giocatore, passate alle schermate. Ognuna traduce un gesto dell'utente in un
  // messaggio al server ed eventualmente in un aggiornamento locale dello stato.
  const actions = {
    // Partita contro il computer: livello di difficoltà e se le navi possono toccarsi.
    playAi: (level: number, adjacent: boolean) =>
      send({ t: 'create_room', nick: rememberNick(), mode: 'ai', level, adjacent }),
    // Crea una stanza online (giocatore contro giocatore) da condividere con un amico.
    createOnline: (adjacent: boolean) =>
      send({ t: 'create_room', nick: rememberNick(), mode: 'pvp', adjacent }),
    // Entra in una stanza esistente con il codice dato.
    join: (code: string) => send({ t: 'join_room', code, nick: rememberNick() }),
    // Conferma la disposizione delle navi.
    place: (ships: ShipPos[]) => {
      // Ricorda localmente le proprie navi, così da poterle disegnare sulla propria griglia...
      dispatch({ type: 'placeSent', ships })
      // ...e le invia al server, che le valida.
      send({ t: 'place', ships })
    },
    // Spara alla casella (riga r, colonna c) della griglia avversaria; l'esito arriva dal server.
    shoot: (r: number, c: number) => send({ t: 'shoot', r, c }),
    // Chiede la rivincita.
    rematch: () => {
      // Segna la richiesta come inviata solo se il messaggio è davvero partito (socket aperto).
      if (send({ t: 'rematch' })) dispatch({ type: 'rematchSent' })
    },
    // Lascia la partita e torna alla lobby.
    backToLobby: () => {
      // Avvisa il server che si esce dalla stanza.
      send({ t: 'leave' })
      // Riporta lo stato a quello iniziale (mantenendo lo stato della connessione).
      dispatch({ type: 'left' })
      // Dimentica l'invito, altrimenti alla prossima riconnessione si rientrerebbe nella stanza.
      setInvite(null)
      // Riporta l'indirizzo a "/" senza ricaricare la pagina né aggiungere voci alla cronologia.
      history.replaceState(null, '', '/')
    },
    // Chiude subito il messaggio d'errore (pulsante "Chiudi" del toast).
    dismissError: () => dispatch({ type: 'dismissError' }),
  }

  // Tutto ciò che serve ai componenti per disegnare l'interfaccia e far giocare l'utente.
  return { state, nick, setNick, invite, replaced, actions }
}
