// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { Board } from '../../components/Board'
import { useI18n } from '../../i18n'
import { hulls, key } from '../../state/fleet'
import type { GameState } from '../../state/reducer'
import { CELL_ARIA } from './marks'

/** La tua griglia: navi visibili e colpi subiti. */
export function OwnBoard({ state }: { state: GameState }) {
  const { t } = useI18n()
  const { received, lastShot } = state
  const mine = hulls(state.myShips)

  return (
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
            last: lastShot?.by === 'opp' && lastShot.r === r && lastShot.c === c,
            aria: mark ? t(CELL_ARIA[mark]) : mine[k] ? t('cellShip') : t('cellWater'),
          }
        }}
      />
    </div>
  )
}
