// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Dati salvati nel browser: solo nick e token di sessione (SPEC §9).
// Si usa localStorage, che conserva coppie chiave/valore (stringhe) anche dopo la chiusura del
// browser. Lingua e suoni invece NON vengono salvati: valgono solo per la visita corrente.

// Tipo della sessione: codice della stanza e token segreto per riprendere la partita.
import type { Session } from '../state/reducer'

// Chiave sotto cui si salva il nick; il prefisso "bn." (battaglia navale) evita collisioni.
const NICK_KEY = 'bn.nick'
// Chiave sotto cui si salva la sessione, in formato JSON.
const SESSION_KEY = 'bn.session'

/** Nick salvato nell'ultima visita, o stringa vuota se non ce n'è uno. */
export function loadNick(): string {
  // getItem restituisce null se la chiave non esiste: "??" lo sostituisce con ''.
  return localStorage.getItem(NICK_KEY) ?? ''
}

/** Salva il nick, così la prossima volta il campo della lobby è già compilato. */
export function saveNick(nick: string): void {
  // Scrive (o sovrascrive) il valore sotto la chiave del nick.
  localStorage.setItem(NICK_KEY, nick)
}

/**
 * Sessione salvata (stanza + token), usata per riprendere la partita dopo un ricaricamento.
 * @returns la sessione se c'è ed è ben formata, altrimenti null
 */
export function loadSession(): Session | null {
  // try/catch: il contenuto potrebbe essere stato alterato e non essere JSON valido.
  try {
    // Legge la stringa e la converte in oggetto; se la chiave manca si analizza 'null',
    // che dà semplicemente null.
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')
    // Il dato viene dal browser, quindi non ci si fida: si accetta solo se code e token sono
    // davvero stringhe ("?." evita errori se s è null). Altrimenti si scarta.
    return typeof s?.code === 'string' && typeof s?.token === 'string' ? s : null
  } catch {
    // JSON non valido: come se non ci fosse alcuna sessione.
    return null
  }
}

/** Salva la sessione corrente, oppure la cancella se è null (partita lasciata o finita). */
export function saveSession(session: Session | null): void {
  // C'è una sessione: la si memorizza come testo JSON.
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  // Nessuna sessione: si rimuove la chiave, così al prossimo avvio non si tenta il resume.
  else localStorage.removeItem(SESSION_KEY)
}

/** Codice della stanza se la pagina è stata aperta da un link di invito /r/CODICE. */
export function inviteFromPath(): string | null {
  // Espressione regolare sul percorso dell'URL: "/r/" seguito da esattamente 5 caratteri
  // alfanumerici (catturati tra parentesi), con una "/" finale facoltativa e nient'altro.
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{5})\/?$/)
  // m[1] è il codice catturato; si porta in maiuscolo perché i codici del server lo sono.
  // Se il percorso non corrisponde, la pagina non è stata aperta da un invito: null.
  return m ? m[1].toUpperCase() : null
}
