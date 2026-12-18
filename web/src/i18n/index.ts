// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { createContext, useContext } from 'react'
import en from './en.json'
import it from './it.json'

export type Key = keyof typeof it
export type Lang = 'it' | 'en'
export const dictionaries: Record<Lang, Record<Key, string>> = { it, en }
export const LANGS: Lang[] = ['it', 'en']

/** Lingua salvata, altrimenti quella del browser; italiano di default. */
export function detectLang(saved: string | null, browser: readonly string[]): Lang {
  if (saved === 'it' || saved === 'en') return saved
  for (const l of browser) {
    const base = l.slice(0, 2).toLowerCase()
    if (base === 'it' || base === 'en') return base
  }
  return 'it'
}

export type T = (key: Key, vars?: Record<string, string | number>) => string

export function translator(lang: Lang): T {
  const dict = dictionaries[lang]
  return (key, vars) =>
    dict[key].replace(/\{(\w+)\}/g, (m, name: string) => String(vars?.[name] ?? m))
}

export const I18n = createContext<{ t: T; lang: Lang; setLang: (l: Lang) => void }>({
  t: translator('it'),
  lang: 'it',
  setLang: () => {},
})

export const useI18n = () => useContext(I18n)

const SHIP_KEYS = ['ship5', 'ship4', 'ship3', 'ship3b', 'ship2'] as const
/** Nome della nave i-esima della flotta (FLEET). */
export const shipName = (t: T, i: number) => t(SHIP_KEYS[i])
