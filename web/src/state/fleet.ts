// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Utilità di piazzamento lato client (anteprima e "Disponi a caso").
// La validazione vera la fa il server.

import type { Cell, ShipPos } from './types'

export const SIZE = 10
export const FLEET = [5, 4, 3, 3, 2] as const
export const ROWS = 'ABCDEFGHIJ'

export const key = (r: number, c: number) => `${r},${c}`
export const label = (r: number, c: number) => `${ROWS[r]}${c + 1}`

export function shipCells(s: ShipPos): Cell[] {
  return Array.from({ length: s.size }, (_, i): Cell =>
    s.horizontal ? [s.r, s.c + i] : [s.r + i, s.c],
  )
}

/** Celle attorno (anche in diagonale) alle celle date, escluse quelle stesse. */
export function halo(cells: Cell[]): Cell[] {
  const own = new Set(cells.map(([r, c]) => key(r, c)))
  const out = new Map<string, Cell>()
  for (const [r, c] of cells)
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const k = key(r + dr, c + dc)
        if (!own.has(k)) out.set(k, [r + dr, c + dc])
      }
  return [...out.values()]
}

/** La nave sta nella griglia e non si sovrappone alle altre; se `adjacent` è falso
 * non può nemmeno toccarle (neanche in diagonale). */
export function canPlace(ship: ShipPos, others: ShipPos[], adjacent = true): boolean {
  const occupied = others.flatMap(shipCells)
  const blocked = adjacent ? occupied : [...occupied, ...halo(occupied)]
  const taken = new Set(blocked.map(([r, c]) => key(r, c)))
  return shipCells(ship).every(
    ([r, c]) => r >= 0 && c >= 0 && r < SIZE && c < SIZE && !taken.has(key(r, c)),
  )
}

export function randomFleet(adjacent = true, rand: () => number = Math.random): ShipPos[] {
  for (;;) {
    const ships: ShipPos[] = []
    for (const size of FLEET) {
      for (let attempt = 0; attempt < 200; attempt++) {
        const horizontal = rand() < 0.5
        const ship = {
          size,
          horizontal,
          r: Math.floor(rand() * (horizontal ? SIZE : SIZE - size + 1)),
          c: Math.floor(rand() * (horizontal ? SIZE - size + 1 : SIZE)),
        }
        if (canPlace(ship, ships, adjacent)) {
          ships.push(ship)
          break
        }
      }
    }
    if (ships.length === FLEET.length) return ships
  }
}

/** Per ogni nave della flotta (in ordine), se risulta affondata. Gestisce le due navi da 3. */
export function sunkFlags(sunk: { size: number }[]): boolean[] {
  const left = sunk.map((s) => s.size)
  return FLEET.map((size) => {
    const i = left.indexOf(size)
    if (i < 0) return false
    left.splice(i, 1)
    return true
  })
}

/** Mappa cella -> classi scafo per disegnare le navi come un tratto continuo. */
export function hulls(ships: ShipPos[], variant = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const s of ships) {
    shipCells(s).forEach(([r, c], i) => {
      const end = i === 0 ? ' start' : i === s.size - 1 ? ' end' : ''
      out[key(r, c)] = `hull ${s.horizontal ? 'h' : 'v'}${end} ${variant}`.trim()
    })
  }
  return out
}
