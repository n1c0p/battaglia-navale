// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// LANGS: elenco delle lingue disponibili; useI18n: accesso al contesto; Lang: tipo della lingua.
import { LANGS, useI18n, type Lang } from '../i18n'

// Nome di ogni lingua scritto nella lingua stessa, così è riconoscibile da chi la parla.
// Record<Lang, string> obbliga ad avere una voce per ogni lingua supportata.
const LANG_NAMES: Record<Lang, string> = { it: 'Italiano', en: 'English' }

/** Selettore della lingua dell'interfaccia. Non riceve props: usa solo il contesto I18n. */
export function LanguageSelect() {
  // Traduttore, lingua corrente e funzione per cambiarla, forniti da I18n.Provider in App.
  const { t, lang, setLang } = useI18n()
  return (
    <label className="lang">
      {/* Etichetta visibile solo ai lettori di schermo (classe sr-only), per dire a cosa
          serve la tendina. */}
      <span className="sr-only">{t('language')}</span>
      {/* Tendina "controllata": il valore mostrato è sempre lang (dallo stato di App). Quando
          l'utente sceglie un'altra voce, setLang aggiorna lo stato e tutta l'interfaccia si
          ridisegna nella nuova lingua. "as Lang" dice a TypeScript che il valore è una lingua
          valida (le opzioni vengono tutte da LANGS). */}
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {/* Un'opzione per ogni lingua. La prop key serve a React per riconoscere ogni
            elemento della lista tra un rendering e l'altro. */}
        {LANGS.map((l) => (
          <option key={l} value={l}>
            {LANG_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  )
}
