// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'
import { LanguageSelect } from './LanguageSelect'
import { SoundToggle } from './SoundToggle'

interface Props {
  inGame: boolean
  sound: boolean
  onToggleSound: () => void
}

/** Testata: titolo e strumenti (suoni, lingua). */
export function Header({ inGame, sound, onToggleSound }: Props) {
  const { t } = useI18n()
  return (
    <header className="masthead">
      <h1>
        <a href="/" onClick={(e) => inGame && e.preventDefault()}>
          {t('title')}
        </a>
      </h1>
      <div className="tools">
        <SoundToggle enabled={sound} onToggle={onToggleSound} />
        <LanguageSelect />
      </div>
    </header>
  )
}
