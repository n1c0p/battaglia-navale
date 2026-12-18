// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useState, type FormEvent } from 'react'
import { useI18n } from '../../i18n'

interface Props {
  disabled: boolean
  onSubmit: (code: string) => (e?: FormEvent) => void
}

/** Ingresso in una partita online con il codice di 5 caratteri. */
export function JoinForm({ disabled, onSubmit }: Props) {
  const { t } = useI18n()
  const [code, setCode] = useState('')
  return (
    <form className="join" onSubmit={onSubmit(code)}>
      <label htmlFor="code">{t('joinCode')}</label>
      <div className="inline">
        <input
          id="code"
          value={code}
          maxLength={5}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          pattern="[A-Za-z0-9]{5}"
          required
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        <button disabled={disabled || code.length !== 5}>{t('join')}</button>
      </div>
    </form>
  )
}
