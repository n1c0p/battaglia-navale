// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { shipName, useI18n } from '../../i18n'
import { FLEET, sunkFlags } from '../../state/fleet'
import type { SunkShip } from '../../state/types'

/** Flotta avversaria: le navi affondate sono barrate. */
export function EnemyFleetList({ sunk }: { sunk: SunkShip[] }) {
  const { t } = useI18n()
  const flags = sunkFlags(sunk)
  return (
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
  )
}
