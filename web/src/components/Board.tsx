// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useState, type KeyboardEvent } from 'react'
import { label, ROWS, SIZE } from '../state/fleet'
import type { ShotOutcome } from '../state/types'

export interface CellView {
  hull?: string // classi dello scafo: "hull h start" ecc.
  mark?: ShotOutcome | 'known' // known = acqua certa (attorno a nave affondata, navi non a contatto)
  last?: boolean // ultimo colpo su questa griglia
  preview?: 'ok' | 'bad'
  aria: string
}

interface Props {
  title: string
  view: (r: number, c: number) => CellView
  onCell?: (r: number, c: number) => void
  onHover?: (cell: [number, number] | null) => void
  canClick?: (r: number, c: number) => boolean
  className?: string
}

export function Board({ title, view, onCell, onHover, canClick, className = '' }: Props) {
  const [focus, setFocus] = useState<[number, number]>([0, 0])
  const interactive = Boolean(onCell)

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }
    const d = moves[e.key]
    if (!d) return
    e.preventDefault()
    const r = Math.min(SIZE - 1, Math.max(0, focus[0] + d[0]))
    const c = Math.min(SIZE - 1, Math.max(0, focus[1] + d[1]))
    e.currentTarget.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus()
  }

  return (
    <div
      className={`board ${interactive ? 'interactive' : ''} ${className}`}
      role="grid"
      aria-label={title}
      onKeyDown={interactive ? onKeyDown : undefined}
      onMouseLeave={() => onHover?.(null)}
    >
      <div className="corner" aria-hidden="true" />
      {Array.from({ length: SIZE }, (_, c) => (
        <div key={`h${c}`} className="coord" aria-hidden="true">
          {c + 1}
        </div>
      ))}
      {Array.from({ length: SIZE }, (_, r) => (
        <div
          key={`r${r}`}
          role="row"
          className={`row${r === 0 ? ' first' : ''}${r === SIZE - 1 ? ' last' : ''}`}
        >
          <div className="coord" aria-hidden="true">
            {ROWS[r]}
          </div>
          {Array.from({ length: SIZE }, (_, c) => {
            const v = view(r, c)
            const cls = ['cell', v.preview && `preview-${v.preview}`, v.last && 'last']
              .filter(Boolean)
              .join(' ')
            const content = (
              <>
                {v.hull && <span className={v.hull} />}
                {v.mark && <span className={`mark ${v.mark}`} />}
              </>
            )
            const aria = `${label(r, c)}: ${v.aria}`
            if (!interactive) {
              return (
                <div key={c} role="gridcell" className={cls} aria-label={aria}>
                  {content}
                </div>
              )
            }
            const enabled = canClick ? canClick(r, c) : true
            const focused = focus[0] === r && focus[1] === c
            return (
              <button
                key={c}
                type="button"
                role="gridcell"
                className={cls}
                data-cell={`${r}-${c}`}
                aria-label={aria}
                aria-disabled={!enabled}
                tabIndex={focused ? 0 : -1}
                onClick={() => enabled && onCell?.(r, c)}
                onMouseEnter={() => onHover?.([r, c])}
                onFocus={() => {
                  setFocus([r, c])
                  onHover?.([r, c])
                }}
              >
                {content}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
