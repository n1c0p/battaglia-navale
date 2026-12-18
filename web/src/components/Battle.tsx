// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { shipName, useI18n, type Key } from '../i18n'
import { FLEET, halo, hulls, key, label, shipCells, sunkFlags } from '../state/fleet'
import type { GameState } from '../state/reducer'
import type { ShipPos, ShotOutcome, SunkShip } from '../state/types'
import { Board } from './Board'
import { Legend } from './Legend'

function toShip(s: SunkShip): ShipPos {
  const rs = s.cells.map(([r]) => r)
  const cs = s.cells.map(([, c]) => c)
  return { size: s.size, r: Math.min(...rs), c: Math.min(...cs), horizontal: new Set(rs).size === 1 }
}

const CELL_ARIA: Record<ShotOutcome, Key> = { miss: 'cellMiss', hit: 'cellHit', sunk: 'cellSunk' }
const REASON = { all_sunk: 'reasonAllSunk', resign: 'reasonResign', timeout: 'reasonTimeout' }

interface Props {
  state: GameState
  opponent: string
  onShoot: (r: number, c: number) => void
  onRematch: () => void
  onLeave: () => void
  onNewGame: () => void
}

export function Battle({ state, opponent, onShoot, onRematch, onLeave, onNewGame }: Props) {
  const { t } = useI18n()
  const { gameOver, turn, fired, received, lastShot } = state

  const mine = hulls(state.myShips)
  const sunkHulls = hulls(state.oppSunk.map(toShip), 'sunk')
  // a fine partita: solo le navi avversarie rimaste a galla (le affondate hanno già la sagoma)
  const afloat = (gameOver?.opponent_ships ?? []).filter(
    (s) => !shipCells(s).every(([r, c]) => fired[key(r, c)] === 'sunk'),
  )
  const ghosts = hulls(afloat, 'ghost')
  const flags = sunkFlags(state.oppSunk)
  // navi non a contatto: attorno a una nave affondata c'è solo acqua
  const knownWater = new Set(
    state.adjacent ? [] : halo(state.oppSunk.flatMap((s) => s.cells)).map(([r, c]) => key(r, c)),
  )
  const isLast = (by: 'you' | 'opp', r: number, c: number) =>
    lastShot?.by === by && lastShot.r === r && lastShot.c === c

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
          <div className={`result ${gameOver.winner === 'you' ? 'won' : 'lost'}`}>
            <h2 className="turn-flag">{t(gameOver.winner === 'you' ? 'won' : 'lost')}</h2>
            <p>
              {t(
                `${REASON[gameOver.reason]}${gameOver.winner === 'you' ? 'Won' : 'Lost'}` as Key,
                { nick: opponent },
              )}
            </p>
            {Object.keys(ghosts).length > 0 && (
              <p className="hint">{t('revealHint', { nick: opponent })}</p>
            )}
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
              <button onClick={onNewGame}>{t('newGame')}</button>
            </div>
          </div>
        ) : (
          <div className={`turn ${turn === 'you' ? 'mine' : 'theirs'}`}>
            <h2 className="turn-flag" key={turn ?? 'none'}>
              {turn === 'you' ? t('yourTurn') : t('theirTurn', { nick: opponent })}
            </h2>
            <p>{turn === 'you' ? t('yourTurnHint', { nick: opponent }) : t('theirTurnHint')}</p>
          </div>
        )}
        {!gameOver && <p className="last-shot">{announce}</p>}
        <p className="rule-line">
          {t(state.adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}{' '}
          <Legend adjacent={state.adjacent} />
        </p>
      </div>

      <div className="boards">
        <div className="board-wrap enemy">
          <h3>{t('theirFleet', { nick: opponent })}</h3>
          <Board
            title={t('theirFleet', { nick: opponent })}
            className={turn === 'you' ? 'armed' : ''}
            onCell={onShoot}
            canClick={(r, c) => turn === 'you' && !gameOver && !fired[key(r, c)]}
            view={(r, c) => {
              const k = key(r, c)
              const mark = fired[k]
              return {
                hull: sunkHulls[k] ?? ghosts[k],
                mark: mark ?? (knownWater.has(k) ? 'known' : undefined),
                last: isLast('you', r, c),
                aria: mark
                  ? t(CELL_ARIA[mark])
                  : ghosts[k]
                    ? t('cellRevealed')
                    : knownWater.has(k)
                      ? t('cellKnownWater')
                      : t('cellWater'),
              }
            }}
          />
          <ul className="enemy-fleet">
            {FLEET.map((size, i) => (
              <li key={i} className={flags[i] ? 'sunk' : ''}>
                <span className="ship-name">{shipName(t, i)}</span>
                <span className="pips" aria-hidden="true">
                  {'■'.repeat(size)}
                </span>
                {flags[i] && <span className="sr-only">: {t('sunk')}</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="board-wrap own">
          <h3>{t('yourFleet')}</h3>
          <Board
            title={t('yourFleet')}
            view={(r, c) => {
              const k = key(r, c)
              const mark = received[k]
              return {
                hull: mine[k] && (mark === 'sunk' ? `${mine[k]} sunk` : mine[k]),
                mark,
                last: isLast('opp', r, c),
                aria: mark ? t(CELL_ARIA[mark]) : mine[k] ? t('cellShip') : t('cellWater'),
              }
            }}
          />
        </div>
      </div>

      {!gameOver && (
        <button className="leave" onClick={() => window.confirm(t('leaveConfirm')) && onLeave()}>
          {t('leave')}
        </button>
      )}
    </section>
  )
}
