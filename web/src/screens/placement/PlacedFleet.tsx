// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { Board } from '../../components/Board'
import { LeaveButton } from '../../components/LeaveButton'
import { useI18n } from '../../i18n'
import { hulls, key } from '../../state/fleet'
import type { ShipPos } from '../../state/types'

interface Props {
  ships: ShipPos[]
  waitingFor: string | null
  onLeave: () => void
}

/** Flotta confermata: si aspetta che l'avversario finisca di disporre la sua. */
export function PlacedFleet({ ships, waitingFor, onLeave }: Props) {
  const { t } = useI18n()
  const map = hulls(ships)
  return (
    <section className="placement">
      <h2>{t('placeTitle')}</h2>
      <p role="status">{t('waitingPlacement', { nick: waitingFor ?? t('opponent') })}</p>
      <Board
        title={t('yourFleet')}
        view={(r, c) => ({
          hull: map[key(r, c)],
          aria: map[key(r, c)] ? t('cellShip') : t('cellWater'),
        })}
      />
      <LeaveButton onLeave={onLeave} />
    </section>
  )
}
