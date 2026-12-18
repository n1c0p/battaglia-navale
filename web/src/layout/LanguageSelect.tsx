// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { LANGS, useI18n, type Lang } from '../i18n'

const LANG_NAMES: Record<Lang, string> = { it: 'Italiano', en: 'English' }

/** Selettore della lingua dell'interfaccia. */
export function LanguageSelect() {
  const { t, lang, setLang } = useI18n()
  return (
    <label className="lang">
      <span className="sr-only">{t('language')}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l} value={l}>
            {LANG_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  )
}
