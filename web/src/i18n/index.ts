// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Traduzioni dell'interfaccia (italiano e inglese), senza librerie esterne:
// due dizionari JSON, una funzione di traduzione e un contesto React per distribuirla.
// createContext/useContext: il meccanismo di React per condividere un valore con tutti
// i componenti senza passarlo a mano di componente in componente.
import { createContext, useContext } from 'react'
// Dizionari: oggetti { chiave: testo } importati direttamente dai file JSON (lo fa Vite).
import en from './en.json'
import it from './it.json'

// Le chiavi di traduzione valide sono quelle del dizionario italiano: un refuso in una
// chiave diventa così un errore di compilazione.
export type Key = keyof typeof it
// Lingue supportate.
export type Lang = 'it' | 'en'
// Dizionari per lingua. Il tipo obbliga quello inglese ad avere le stesse chiavi.
export const dictionaries: Record<Lang, Record<Key, string>> = { it, en }
// Elenco delle lingue, nell'ordine in cui le mostra il selettore.
export const LANGS: Lang[] = ['it', 'en']

/** Lingua salvata, altrimenti quella del browser; italiano di default. */
export function detectLang(saved: string | null, browser: readonly string[]): Lang {
  // Se l'utente ha già scelto una lingua valida (salvata nel browser), vince quella.
  if (saved === 'it' || saved === 'en') return saved
  // Altrimenti scorre le lingue preferite del browser (navigator.languages), in ordine.
  for (const l of browser) {
    // Prende solo il codice base: "en-US" → "en", "IT" → "it".
    const base = l.slice(0, 2).toLowerCase()
    // La prima supportata è quella buona.
    if (base === 'it' || base === 'en') return base
  }
  // Nessuna lingua supportata tra le preferite: italiano.
  return 'it'
}

// Firma della funzione di traduzione: chiave più eventuali valori per i segnaposto.
export type T = (key: Key, vars?: Record<string, string | number>) => string

/** Funzione di traduzione per una lingua. */
export function translator(lang: Lang): T {
  // Dizionario della lingua scelta, preso una volta sola.
  const dict = dictionaries[lang]
  // La funzione restituita cerca il testo e sostituisce i segnaposto {nome}:
  // es. "Tocca a {nick}" con { nick: 'Bob' } → "Tocca a Bob".
  return (key, vars) =>
    // La regex trova ogni {parola}; `m` è il segnaposto intero, `name` la parola dentro.
    // Se manca il valore, il segnaposto resta com'è (così l'errore si vede a schermo).
    dict[key].replace(/\{(\w+)\}/g, (m, name: string) => String(vars?.[name] ?? m))
}

// Contesto React con traduttore, lingua corrente e funzione per cambiarla.
// Il valore qui sotto è solo un default (italiano, cambio lingua inattivo) usato se un
// componente non è dentro il Provider, ad esempio nei test.
export const I18n = createContext<{ t: T; lang: Lang; setLang: (l: Lang) => void }>({
  t: translator('it'),
  lang: 'it',
  setLang: () => {},
})

// Hook di comodo: `const { t } = useI18n()` in qualsiasi componente.
export const useI18n = () => useContext(I18n)

// Chiavi dei nomi delle navi, nello stesso ordine di FLEET ([5, 4, 3, 3, 2]).
// Le due navi da 3 hanno nomi diversi, per questo "ship3" e "ship3b".
const SHIP_KEYS = ['ship5', 'ship4', 'ship3', 'ship3b', 'ship2'] as const
/** Nome della nave i-esima della flotta (FLEET). */
export const shipName = (t: T, i: number) => t(SHIP_KEYS[i])
