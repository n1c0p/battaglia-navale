// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { LeaveButton } from '../../components/LeaveButton'
import { Legend } from '../../components/Legend'
import { useI18n } from '../../i18n'
import { label } from '../../state/fleet'
import type { GameState } from '../../state/reducer'
import { EnemyBoard } from './EnemyBoard'
import { GameOverPanel } from './GameOverPanel'
import { shipsAfloat } from './marks'
import { OwnBoard } from './OwnBoard'
import { TurnStatus } from './TurnStatus'

interface Props {
  state: GameState
  opponent: string
  onShoot: (r: number, c: number) => void
  onRematch: () => void
  onLeave: () => void
}

/** Schermata di battaglia: stato del turno (o esito), le due griglie, abbandono. */
export function Battle({ state, opponent, onShoot, onRematch, onLeave }: Props) {
  const { t } = useI18n()
  const { gameOver, lastShot } = state

  const announce =
    lastShot &&
    t(lastShot.by === 'you' ? 'shotYou' : 'shotOpp', {
      nick: opponent,
      cell: label(lastShot.r, lastShot.c),
      result: t(lastShot.result),
    })

  return (
    <section className="battle">
      <div className="status" aria-live="polite">
        {gameOver ? (
          <GameOverPanel
            gameOver={gameOver}
            state={state}
            opponent={opponent}
            someAfloat={shipsAfloat(gameOver, state.fired).length > 0}
            onRematch={onRematch}
            onLeave={onLeave}
          />
        ) : (
          <TurnStatus turn={state.turn} opponent={opponent} />
        )}
        {!gameOver && <p className="last-shot">{announce}</p>}
        <div className="rule-line">
          {t(state.adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}{' '}
          <Legend adjacent={state.adjacent} />
        </div>
      </div>

      <div className="boards">
        <EnemyBoard state={state} opponent={opponent} onShoot={onShoot} />
        <OwnBoard state={state} />
      </div>

      {!gameOver && <LeaveButton onLeave={onLeave} />}
    </section>
  )
}
