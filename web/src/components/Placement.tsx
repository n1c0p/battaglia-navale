// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useEffect, useState } from 'react'
import { shipName, useI18n } from '../i18n'
import { canPlace, FLEET, hulls, key, randomFleet, shipCells } from '../state/fleet'
import type { ShipPos } from '../state/types'
import { Board } from './Board'

interface Props {
  placed: boolean
  myShips: ShipPos[]
  waitingFor: string | null // nick dell'avversario se si attende la sua disposizione
  adjacent: boolean // regola della stanza
  onReady: (ships: ShipPos[]) => void
  onLeave: () => void
}

export function Placement({
  placed,
  myShips,
  waitingFor,
  adjacent,
  onReady,
  onLeave,
}: Props) {
  const { t } = useI18n()
  const [ships, setShips] = useState<(ShipPos | null)[]>(() => FLEET.map(() => null))
  const [sel, setSel] = useState(0)
  const [horizontal, setHorizontal] = useState(true)
  const [hover, setHover] = useState<[number, number] | null>(null)

  const others = (except: number) => ships.filter((s, i): s is ShipPos => !!s && i !== except)
  const complete = ships.every(Boolean)

  const leave = (
    <button className="leave" onClick={() => window.confirm(t('leaveConfirm')) && onLeave()}>
      {t('leave')}
    </button>
  )

  useEffect(() => {
    if (placed) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'r' || e.key === 'R') && !(e.target instanceof HTMLInputElement)) {
        setHorizontal((h) => !h)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placed])

  if (placed) {
    const map = hulls(myShips)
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
        {leave}
      </section>
    )
  }

  const current = ships[sel] === null ? sel : -1
  const preview: ShipPos | null =
    hover && current >= 0 ? { size: FLEET[current], r: hover[0], c: hover[1], horizontal } : null
  const previewOk = preview ? canPlace(preview, others(current), adjacent) : false
  const previewCells = new Set(preview ? shipCells(preview).map(([r, c]) => key(r, c)) : [])
  const map = hulls(ships.filter((s): s is ShipPos => !!s))
  const owner = (r: number, c: number) =>
    ships.findIndex((s) => s && shipCells(s).some(([sr, sc]) => sr === r && sc === c))

  function nextFree(list: (ShipPos | null)[], from: number) {
    for (let k = 0; k < FLEET.length; k++) {
      const i = (from + k) % FLEET.length
      if (!list[i]) return i
    }
    return from
  }

  function onCell(r: number, c: number) {
    // calcolata dal click e non dall'hover: su touch l'hover non esiste
    const candidate = current >= 0 ? { size: FLEET[current], r, c, horizontal } : null
    const ok = candidate !== null && canPlace(candidate, others(current), adjacent)
    const i = owner(r, c)
    if (i >= 0 && !ok) {
      // riprendi in mano la nave già posata
      const next = ships.slice()
      setHorizontal(ships[i]!.horizontal)
      next[i] = null
      setShips(next)
      setSel(i)
      return
    }
    if (candidate && ok) {
      const next = ships.slice()
      next[current] = candidate
      setShips(next)
      setSel(nextFree(next, current))
    }
  }

  return (
    <section className="placement">
      <h2>{t('placeTitle')}</h2>
      <p className="hint">{t('placeHint')}</p>
      <p className="rule-line">{t(adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}</p>
      <div className="placement-layout">
        <Board
          title={t('yourFleet')}
          onCell={onCell}
          onHover={setHover}
          view={(r, c) => {
            const k = key(r, c)
            return {
              hull: map[k],
              preview: previewCells.has(k) ? (previewOk ? 'ok' : 'bad') : undefined,
              aria: map[k] ? t('cellShip') : t('cellWater'),
            }
          }}
        />
        <div className="dock">
          <ol className="fleet-list">
            {FLEET.map((size, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={`ship-pick ${i === current ? 'current' : ''} ${ships[i] ? 'done' : ''}`}
                  aria-pressed={i === current}
                  onClick={() => {
                    if (ships[i]) {
                      const next = ships.slice()
                      next[i] = null
                      setShips(next)
                    }
                    setSel(i)
                  }}
                >
                  <span className="ship-name">{shipName(t, i)}</span>
                  <span className="pips" aria-hidden="true">
                    {'■'.repeat(size)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <p className="orientation" aria-live="polite">
            {horizontal ? t('horizontal') : t('vertical')}
          </p>
          <div className="actions">
            <button onClick={() => setHorizontal((h) => !h)}>{t('rotate')}</button>
            <button
              onClick={() => {
                setShips(randomFleet(adjacent))
                setSel(0)
              }}
            >
              {t('randomize')}
            </button>
            <button
              onClick={() => {
                setShips(FLEET.map(() => null))
                setSel(0)
              }}
            >
              {t('reset')}
            </button>
            <button
              className="primary"
              disabled={!complete}
              onClick={() => onReady(ships as ShipPos[])}
            >
              {t('ready')}
            </button>
          </div>
        </div>
      </div>
      {leave}
    </section>
  )
}
