// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'
import type { GameState } from '../state/reducer'

interface Props {
  state: GameState
  opponent: string
}

/** Avvisi di connessione: nostra e dell'avversario. */
export function Banners({ state, opponent }: Props) {
  const { t } = useI18n()
  return (
    <div className="banners" aria-live="polite">
      {state.conn === 'reconnecting' && <p className="banner">{t('reconnecting')}</p>}
      {state.conn === 'connecting' && <p className="banner quiet">{t('connecting')}</p>}
      {state.opponentAway !== null && !state.gameOver && (
        <p className="banner">
          {state.opponentAway > 0
            ? t('opponentAway', { nick: opponent, s: state.opponentAway })
            : t('opponentAwayShort', { nick: opponent })}
        </p>
      )}
    </div>
  )
}
