// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useMemo, useState } from 'react'
import { useDocumentMeta } from './hooks/useDocumentMeta'
import { useGame } from './hooks/useGame'
import { useGameSounds } from './hooks/useGameSounds'
import { detectLang, I18n, translator, type Lang } from './i18n'
import { Banners } from './layout/Banners'
import { ErrorToast } from './layout/ErrorToast'
import { Footer } from './layout/Footer'
import { Header } from './layout/Header'
import { ReplacedOverlay } from './layout/ReplacedOverlay'
import { Screen } from './layout/Screen'

/** Radice dell'app: lingua, suoni e layout attorno alla schermata corrente. */
export default function App() {
  const game = useGame()
  const { state } = game
  // Lingua e suoni valgono per la visita corrente (non vengono salvati: SPEC §9)
  const [lang, setLang] = useState<Lang>(() => detectLang(null, navigator.languages))
  const [sound, setSound] = useState(false)

  const i18n = useMemo(() => ({ t: translator(lang), lang, setLang }), [lang])
  const { t } = i18n
  useDocumentMeta(lang, t('title'))
  useGameSounds(sound, state)

  const opponent = state.mode === 'ai' ? t('computer') : (state.opponentNick ?? t('opponent'))

  return (
    <I18n.Provider value={i18n}>
      <div className="page">
        <Header
          inGame={state.phase !== null}
          sound={sound}
          onToggleSound={() => setSound((v) => !v)}
        />
        <Banners state={state} opponent={opponent} />
        <main>
          <Screen game={game} opponent={opponent} />
        </main>
        {state.error && <ErrorToast code={state.error} onClose={game.actions.dismissError} />}
        {game.replaced && <ReplacedOverlay />}
        <Footer />
      </div>
    </I18n.Provider>
  )
}
