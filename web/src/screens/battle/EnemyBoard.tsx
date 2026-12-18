// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { Board } from '../../components/Board'
import { useI18n } from '../../i18n'
import { hulls, key } from '../../state/fleet'
import type { GameState } from '../../state/reducer'
import { EnemyFleetList } from './EnemyFleetList'
import { CELL_ARIA, knownWater, shipsAfloat, sunkToShip } from './marks'

interface Props {
  state: GameState
  opponent: string
  onShoot: (r: number, c: number) => void
}

/** Griglia avversaria: si spara qui; si vedono solo colpi, affondate e, a fine partita, il resto. */
export function EnemyBoard({ state, opponent, onShoot }: Props) {
  const { t } = useI18n()
  const { turn, gameOver, fired, lastShot } = state
  const sunkHulls = hulls(state.oppSunk.map(sunkToShip), 'sunk')
  const ghosts = hulls(shipsAfloat(gameOver, fired), 'ghost')
  const water = knownWater(state.adjacent, state.oppSunk)
  const title = t('theirFleet', { nick: opponent })

  return (
    <div className="board-wrap enemy">
      <h3>{title}</h3>
      <Board
        title={title}
        className={turn === 'you' ? 'armed' : ''}
        onCell={onShoot}
        canClick={(r, c) => turn === 'you' && !gameOver && !fired[key(r, c)]}
        view={(r, c) => {
          const k = key(r, c)
          const mark = fired[k]
          return {
            hull: sunkHulls[k] ?? ghosts[k],
            mark: mark ?? (water.has(k) ? 'known' : undefined),
            last: lastShot?.by === 'you' && lastShot.r === r && lastShot.c === c,
            aria: mark
              ? t(CELL_ARIA[mark])
              : ghosts[k]
                ? t('cellRevealed')
                : water.has(k)
                  ? t('cellKnownWater')
                  : t('cellWater'),
          }
        }}
      />
      <EnemyFleetList sunk={state.oppSunk} />
    </div>
  )
}
