// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useState } from 'react'
import { useI18n } from '../../i18n'

export function Waiting({ code, onCancel }: { code: string; onCancel: () => void }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}/r/${code}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // senza permesso: il link resta selezionabile a mano
    }
  }

  return (
    <section className="waiting">
      <h2>{t('waitingTitle')}</h2>
      <p>{t('waitingHint')}</p>
      <p className="room-code" aria-label={`${t('code')}: ${code.split('').join(' ')}`}>
        {code}
      </p>
      <p className="invite-link">
        <a href={link}>{link}</a>
      </p>
      <div className="actions">
        <button className="primary" onClick={copy}>
          {copied ? t('linkCopied') : t('copyLink')}
        </button>
        <button onClick={onCancel}>{t('cancel')}</button>
      </div>
      <p className="pending" role="status">
        {t('waitingOpponent')}
      </p>
    </section>
  )
}
