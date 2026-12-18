// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { shipName, useI18n } from '../../i18n'
import { FLEET } from '../../state/fleet'
import type { ShipPos } from '../../state/types'

interface Props {
  ships: (ShipPos | null)[]
  current: number // indice della nave in mano, -1 se sono tutte posate
  onPick: (index: number) => void
}

/** Elenco delle navi della flotta: quella in mano, quelle già posate. */
export function ShipPicker({ ships, current, onPick }: Props) {
  const { t } = useI18n()
  return (
    <ol className="fleet-list">
      {FLEET.map((size, i) => (
        <li key={i}>
          <button
            type="button"
            className={`ship-pick ${i === current ? 'current' : ''} ${ships[i] ? 'done' : ''}`}
            aria-pressed={i === current}
            onClick={() => onPick(i)}
          >
            <span className="ship-name">{shipName(t, i)}</span>
            <span className="pips" aria-hidden="true">
              {'■'.repeat(size)}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}
