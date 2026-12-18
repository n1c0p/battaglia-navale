// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../../i18n'
import type { Who } from '../../state/types'

interface Props {
  turn: Who | null
  opponent: string
}

/** Di chi è il turno; l'evidenziatore passa sul titolo quando tocca a te. */
export function TurnStatus({ turn, opponent }: Props) {
  const { t } = useI18n()
  return (
    <div className={`turn ${turn === 'you' ? 'mine' : 'theirs'}`}>
      <h2 className="turn-flag" key={turn ?? 'none'}>
        {turn === 'you' ? t('yourTurn') : t('theirTurn', { nick: opponent })}
      </h2>
      <p>{turn === 'you' ? t('yourTurnHint', { nick: opponent }) : t('theirTurnHint')}</p>
    </div>
  )
}
