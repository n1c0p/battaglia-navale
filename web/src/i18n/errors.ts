// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import type { Key } from '.'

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
  return (ERR_CODES.includes(code) ? `err_${code}` : 'err_unknown') as Key
}
