// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useRef } from 'react'
import { useI18n, type Key } from '../i18n'

/** Una casella dimostrativa con gli stessi segni della griglia. */
function Sample({ hull, mark, last }: { hull?: string; mark?: string; last?: boolean }) {
  return (
    <span className={`cell sample ${last ? 'last' : ''}`} aria-hidden="true">
      {hull !== undefined && <span className={`hull h ${hull}`} />}
      {mark && <span className={`mark ${mark}`} />}
    </span>
  )
}

const ROWS: { sample: Parameters<typeof Sample>[0]; text: Key }[] = [
  { sample: { mark: 'miss' }, text: 'legendMiss' },
  { sample: { mark: 'hit' }, text: 'legendHit' },
  { sample: { hull: 'sunk', mark: 'sunk' }, text: 'legendSunk' },
  { sample: { hull: '' }, text: 'legendShip' },
  { sample: { hull: '', mark: 'hit' }, text: 'legendShipHit' },
  { sample: { hull: 'ghost' }, text: 'legendGhost' },
  { sample: { last: true }, text: 'legendLast' },
]

/** Pulsante + finestra (dialog nativo) che spiega segni e regole della partita. */
export function Legend({ adjacent }: { adjacent: boolean }) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const rows = adjacent ? ROWS : [...ROWS, { sample: { mark: 'known' }, text: 'legendKnown' as Key }]

  return (
    <>
      <button type="button" className="link-button" onClick={() => dialog.current?.showModal()}>
        {t('legendOpen')}
      </button>
      <dialog
        ref={dialog}
        className="legend"
        aria-labelledby="legend-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <h2 id="legend-title">{t('legendTitle')}</h2>
        <ul>
          {rows.map((row) => (
            <li key={row.text}>
              <Sample {...row.sample} />
              <span>{t(row.text)}</span>
            </li>
          ))}
        </ul>
        <h3>{t('legendRules')}</h3>
        <p>{t('legendTurns')}</p>
        <p>{t(adjacent ? 'legendTouchYes' : 'legendTouchNo')}</p>
        <form method="dialog">
          <button className="primary" autoFocus>
            {t('close')}
          </button>
        </form>
      </dialog>
    </>
  )
}
