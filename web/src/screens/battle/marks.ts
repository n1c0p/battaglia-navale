// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Calcoli sulle griglie in battaglia, condivisi dai componenti di questa schermata.

import type { Key } from '../../i18n'
import { halo, key, shipCells } from '../../state/fleet'
import type { GameOver, ShipPos, ShotOutcome, SunkShip } from '../../state/types'

/** Testo per gli screen reader di una casella colpita. */
export const CELL_ARIA: Record<ShotOutcome, Key> = {
  miss: 'cellMiss',
  hit: 'cellHit',
  sunk: 'cellSunk',
}

/** Nave affondata (celle) -> posizione (prua, orientamento), per disegnarne la sagoma. */
export function sunkToShip(s: SunkShip): ShipPos {
  const rs = s.cells.map(([r]) => r)
  const cs = s.cells.map(([, c]) => c)
  return { size: s.size, r: Math.min(...rs), c: Math.min(...cs), horizontal: new Set(rs).size === 1 }
}

/** A fine partita: le navi avversarie rimaste a galla (le affondate hanno già la sagoma). */
export function shipsAfloat(
  gameOver: GameOver | null,
  fired: Record<string, ShotOutcome>,
): ShipPos[] {
  return (gameOver?.opponent_ships ?? []).filter(
    (s) => !shipCells(s).every(([r, c]) => fired[key(r, c)] === 'sunk'),
  )
}

/** Navi non a contatto: attorno a una nave affondata c'è solo acqua. */
export function knownWater(adjacent: boolean, sunk: SunkShip[]): Set<string> {
  return new Set(adjacent ? [] : halo(sunk.flatMap((s) => s.cells)).map(([r, c]) => key(r, c)))
}
