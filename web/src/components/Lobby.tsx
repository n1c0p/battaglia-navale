// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useState, type FormEvent } from 'react'
import { useI18n, type Key } from '../i18n'

interface Props {
  nick: string
  setNick: (n: string) => void
  invite: string | null
  disabled: boolean
  onAi: (level: number, adjacent: boolean) => void
  onCreate: (adjacent: boolean) => void
  onJoin: (code: string) => void
}

const LEVELS = [1, 2, 3, 4] as const

export function Lobby({ nick, setNick, invite, disabled, onAi, onCreate, onJoin }: Props) {
  const { t } = useI18n()
  const [level, setLevel] = useState(2)
  const [adjacent, setAdjacent] = useState(true)
  const [code, setCode] = useState(invite ?? '')
  const [missingNick, setMissingNick] = useState(false)

  const withNick = (fn: () => void) => (e?: FormEvent) => {
    e?.preventDefault()
    if (!nick.trim()) {
      setMissingNick(true)
      document.getElementById('nick')?.focus()
      return
    }
    fn()
  }

  const nickField = (
    <div className="field nick-field">
      <label htmlFor="nick">{t('nick')}</label>
      <input
        id="nick"
        value={nick}
        maxLength={20}
        autoComplete="nickname"
        placeholder={t('nickPlaceholder')}
        aria-describedby={missingNick ? 'nick-err' : undefined}
        aria-invalid={missingNick}
        onChange={(e) => {
          setNick(e.target.value)
          setMissingNick(false)
        }}
      />
      {missingNick && (
        <p id="nick-err" className="field-error">
          {t('nickRequired')}
        </p>
      )}
    </div>
  )

  if (invite) {
    return (
      <section className="lobby">
        <p className="lede">{t('invitedTo', { code: invite })}</p>
        <form onSubmit={withNick(() => onJoin(invite))}>
          {nickField}
          <button className="primary" disabled={disabled}>
            {t('join')}
          </button>
        </form>
      </section>
    )
  }

  return (
    <section className="lobby">
      <p className="lede">{t('tagline')}</p>
      {nickField}

      <fieldset className="choices rule-choice">
        <legend>{t('ruleQuestion')}</legend>
        {[true, false].map((v) => (
          <label key={String(v)} className={adjacent === v ? 'chosen' : ''}>
            <input
              type="radio"
              name="adjacent"
              checked={adjacent === v}
              onChange={() => setAdjacent(v)}
            />
            {t(v ? 'ruleTouchYes' : 'ruleTouchNo')}
          </label>
        ))}
      </fieldset>
      <p className="hint rule-hint">{t(adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}</p>

      <form className="block" onSubmit={withNick(() => onAi(level, adjacent))}>
        <h2>{t('vsAi')}</h2>
        <fieldset className="choices levels">
          <legend className="sr-only">{t('vsAi')}</legend>
          {LEVELS.map((lv) => (
            <label key={lv} className={level === lv ? 'chosen' : ''}>
              <input
                type="radio"
                name="level"
                value={lv}
                checked={level === lv}
                onChange={() => setLevel(lv)}
              />
              {t(`level${lv}` as Key)}
            </label>
          ))}
        </fieldset>
        <button className="primary" disabled={disabled}>
          {t('play')}
        </button>
      </form>

      <div className="block">
        <h2>{t('vsFriend')}</h2>
        <button className="primary" disabled={disabled} onClick={withNick(() => onCreate(adjacent))}>
          {t('createOnline')}
        </button>
        <form className="join" onSubmit={withNick(() => onJoin(code))}>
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
      </div>
    </section>
  )
}
