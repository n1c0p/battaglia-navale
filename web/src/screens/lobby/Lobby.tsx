// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useState, type FormEvent } from 'react'
import { useI18n } from '../../i18n'
import { JoinForm } from './JoinForm'
import { LevelChoice } from './LevelChoice'
import { NickField } from './NickField'
import { RuleChoice } from './RuleChoice'

interface Props {
  nick: string
  setNick: (n: string) => void
  invite: string | null
  disabled: boolean
  onAi: (level: number, adjacent: boolean) => void
  onCreate: (adjacent: boolean) => void
  onJoin: (code: string) => void
}

/** Schermata iniziale: nome, regola, partita contro il computer o online. */
export function Lobby({ nick, setNick, invite, disabled, onAi, onCreate, onJoin }: Props) {
  const { t } = useI18n()
  const [level, setLevel] = useState(2)
  const [adjacent, setAdjacent] = useState(true)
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
    <NickField
      nick={nick}
      missing={missingNick}
      onChange={(n) => {
        setNick(n)
        setMissingNick(false)
      }}
    />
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
      <RuleChoice adjacent={adjacent} onChange={setAdjacent} />

      <form className="block" onSubmit={withNick(() => onAi(level, adjacent))}>
        <h2>{t('vsAi')}</h2>
        <LevelChoice level={level} onChange={setLevel} />
        <button className="primary" disabled={disabled}>
          {t('play')}
        </button>
      </form>

      <div className="block">
        <h2>{t('vsFriend')}</h2>
        <button className="primary" disabled={disabled} onClick={withNick(() => onCreate(adjacent))}>
          {t('createOnline')}
        </button>
        <JoinForm disabled={disabled} onSubmit={(code) => withNick(() => onJoin(code))} />
      </div>
    </section>
  )
}
