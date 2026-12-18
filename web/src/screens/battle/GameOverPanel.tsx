// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n, type Key } from '../../i18n'
import type { GameState } from '../../state/reducer'
import type { GameOver } from '../../state/types'

const REASON = { all_sunk: 'reasonAllSunk', resign: 'reasonResign', timeout: 'reasonTimeout' }

interface Props {
  gameOver: GameOver
  state: GameState
  opponent: string
  someAfloat: boolean
  onRematch: () => void
  onLeave: () => void
}

/** Esito della partita, rivincita e ritorno alla lobby. */
export function GameOverPanel({ gameOver, state, opponent, someAfloat, onRematch, onLeave }: Props) {
  const { t } = useI18n()
  const won = gameOver.winner === 'you'
  return (
    <div className={`result ${won ? 'won' : 'lost'}`}>
      <h2 className="turn-flag">{t(won ? 'won' : 'lost')}</h2>
      <p>{t(`${REASON[gameOver.reason]}${won ? 'Won' : 'Lost'}` as Key, { nick: opponent })}</p>
      {someAfloat && <p className="hint">{t('revealHint', { nick: opponent })}</p>}
      {state.opponentGone ? (
        gameOver.reason !== 'resign' && <p>{t('opponentLeft', { nick: opponent })}</p>
      ) : state.rematchSent ? (
        <p>{t('rematchWaiting', { nick: opponent })}</p>
      ) : (
        state.rematchOffered && <p>{t('rematchOffered', { nick: opponent })}</p>
      )}
      <div className="actions">
        {!state.opponentGone && !state.rematchSent && (
          <button className="primary" onClick={onRematch}>
            {state.rematchOffered ? t('acceptRematch') : t('rematch')}
          </button>
        )}
        <button onClick={onLeave}>{t('newGame')}</button>
      </div>
    </div>
  )
}
