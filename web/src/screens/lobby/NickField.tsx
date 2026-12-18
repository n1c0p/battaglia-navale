// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../../i18n'

interface Props {
  nick: string
  missing: boolean
  onChange: (nick: string) => void
}

/** Campo del nome, con l'errore se si prova a giocare senza. */
export function NickField({ nick, missing, onChange }: Props) {
  const { t } = useI18n()
  return (
    <div className="field nick-field">
      <label htmlFor="nick">{t('nick')}</label>
      <input
        id="nick"
        value={nick}
        maxLength={20}
        autoComplete="nickname"
        placeholder={t('nickPlaceholder')}
        aria-describedby={missing ? 'nick-err' : undefined}
        aria-invalid={missing}
        onChange={(e) => onChange(e.target.value)}
      />
      {missing && (
        <p id="nick-err" className="field-error">
          {t('nickRequired')}
        </p>
      )}
    </div>
  )
}
