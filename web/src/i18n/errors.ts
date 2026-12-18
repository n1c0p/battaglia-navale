// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Traduzione dei codici d'errore del server in chiavi del dizionario.
// Solo il tipo Key: l'import sparisce nella compilazione.
import type { Key } from '.'

// Codici d'errore che hanno un messaggio dedicato nei dizionari (chiave "err_<codice>").
// 'room_gone' non arriva dal server: lo genera il reducer quando una stanza sparisce.
const ERR_CODES = [
  'room_not_found',
  'room_gone',
  'room_full',
  'not_your_turn',
  'already_shot',
  'invalid_placement',
  'wrong_phase',
  'rate_limited',
  'bad_message',
]

/** Chiave del messaggio da mostrare per un codice d'errore del server. */
export function errKey(code: string): Key {
  // Codice noto → "err_<codice>"; codice sconosciuto (es. aggiunto in una versione più
  // recente del server) → messaggio generico, invece di una chiave inesistente.
  // Il cast `as Key` serve perché TypeScript non può verificare una stringa composta.
  return (ERR_CODES.includes(code) ? `err_${code}` : 'err_unknown') as Key
}
