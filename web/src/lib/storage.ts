// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Dati salvati nel browser: solo nick e token di sessione (SPEC §9).

import type { Session } from '../state/reducer'

const NICK_KEY = 'bn.nick'
const SESSION_KEY = 'bn.session'

export function loadNick(): string {
  return localStorage.getItem(NICK_KEY) ?? ''
}

export function saveNick(nick: string): void {
  localStorage.setItem(NICK_KEY, nick)
}

export function loadSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')
    return typeof s?.code === 'string' && typeof s?.token === 'string' ? s : null
  } catch {
    return null
  }
}

export function saveSession(session: Session | null): void {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  else localStorage.removeItem(SESSION_KEY)
}

/** Codice della stanza se la pagina è stata aperta da un link di invito /r/CODICE. */
export function inviteFromPath(): string | null {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{5})\/?$/)
  return m ? m[1].toUpperCase() : null
}
