// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'

interface Props {
  enabled: boolean
  onToggle: () => void
}

/** Interruttore dei suoni, spenti di default. */
export function SoundToggle({ enabled, onToggle }: Props) {
  const { t } = useI18n()
  return (
    <button type="button" className="sound-toggle" aria-pressed={enabled} onClick={onToggle}>
      <span aria-hidden="true">{enabled ? '♪ ' : '× '}</span>
      {t('sound')}
    </button>
  )
}
