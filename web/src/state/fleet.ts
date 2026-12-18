// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Utilità di piazzamento lato client (anteprima e "Disponi a caso").
// La validazione vera la fa il server.
// Convenzioni: le coordinate sono (r, c) = (riga, colonna), da 0 a 9, con (0, 0) in alto
// a sinistra. Una nave si descrive con la sua prima cella e l'orientamento (vedi ShipPos).

import type { Cell, ShipPos } from './types'

// Lato della griglia: 10 x 10 celle.
export const SIZE = 10
// Composizione della flotta, in ordine: portaerei (5), corazzata (4), due navi da 3, una da 2.
// `as const` rende l'array di sola lettura con tipi letterali precisi.
export const FLEET = [5, 4, 3, 3, 2] as const
// Lettere usate per nominare le righe: la riga 0 è "A", la riga 9 è "J".
export const ROWS = 'ABCDEFGHIJ'

// Chiave testuale "r,c" di una cella: serve per usare le celle come chiavi di
// oggetti, Map e Set (gli array [r, c] non si confrontano per valore, le stringhe sì).
export const key = (r: number, c: number) => `${r},${c}`
// Etichetta leggibile della cella, come nel gioco da tavolo: (0, 0) → "A1", (9, 9) → "J10".
// Le colonne partono da 1 per l'utente, da 0 nel codice: per questo c + 1.
export const label = (r: number, c: number) => `${ROWS[r]}${c + 1}`

/** Tutte le celle occupate da una nave, a partire dalla prima. */
export function shipCells(s: ShipPos): Cell[] {
  // Crea un array lungo quanto la nave; l'indice i è lo spostamento dalla prima cella.
  return Array.from({ length: s.size }, (_, i): Cell =>
    // Orizzontale: stessa riga, colonna che avanza. Verticale: stessa colonna, riga che avanza.
    s.horizontal ? [s.r, s.c + i] : [s.r + i, s.c],
  )
}

/** Celle attorno (anche in diagonale) alle celle date, escluse quelle stesse. */
export function halo(cells: Cell[]): Cell[] {
  // Insieme delle celle di partenza, per poterle escludere dal risultato.
  const own = new Set(cells.map(([r, c]) => key(r, c)))
  // Risultato indicizzato per chiave: una cella vicina a più celle compare una volta sola.
  const out = new Map<string, Cell>()
  // Per ogni cella di partenza...
  for (const [r, c] of cells)
    // ...esamina le 3 righe (sopra, stessa, sotto)...
    for (let dr = -1; dr <= 1; dr++)
      // ...e le 3 colonne (sinistra, stessa, destra): 9 celle, compresa quella centrale.
      for (let dc = -1; dc <= 1; dc++) {
        // Chiave della cella vicina.
        const k = key(r + dr, c + dc)
        // La aggiunge solo se non fa parte delle celle di partenza. Le celle fuori
        // griglia non vengono scartate: non fanno danni, perché nessuna nave ci starà mai.
        if (!own.has(k)) out.set(k, [r + dr, c + dc])
      }
  // Restituisce le celle raccolte come array.
  return [...out.values()]
}

/** La nave sta nella griglia e non si sovrappone alle altre; se `adjacent` è falso
 * non può nemmeno toccarle (neanche in diagonale). */
export function canPlace(ship: ShipPos, others: ShipPos[], adjacent = true): boolean {
  // Tutte le celle occupate dalle altre navi, in un unico array piatto.
  const occupied = others.flatMap(shipCells)
  // Celle vietate: se il contatto è ammesso solo quelle occupate, altrimenti
  // anche l'"alone" attorno a esse (le 8 celle vicine di ogni cella occupata).
  const blocked = adjacent ? occupied : [...occupied, ...halo(occupied)]
  // Set di chiavi "r,c" per controllare in tempo costante se una cella è vietata.
  const taken = new Set(blocked.map(([r, c]) => key(r, c)))
  // La nave è valida se ogni sua cella...
  return shipCells(ship).every(
    // ...è dentro la griglia (0..SIZE-1 su entrambi gli assi) e non è vietata.
    ([r, c]) => r >= 0 && c >= 0 && r < SIZE && c < SIZE && !taken.has(key(r, c)),
  )
}

/** Flotta disposta a caso e legale. `rand` si può sostituire (es. nei test) per avere
 * risultati ripetibili; di default è Math.random. */
export function randomFleet(adjacent = true, rand: () => number = Math.random): ShipPos[] {
  // Ciclo infinito: si ricomincia da capo finché non si riesce a piazzare tutta la flotta.
  for (;;) {
    // Navi piazzate in questo tentativo.
    const ships: ShipPos[] = []
    // Si piazzano le navi dalla più grande alla più piccola (ordine di FLEET):
    // le grandi sono le più difficili da far stare, meglio metterle quando c'è spazio.
    for (const size of FLEET) {
      // Fino a 200 tentativi casuali per questa nave.
      for (let attempt = 0; attempt < 200; attempt++) {
        // Orientamento a caso, con probabilità 50%.
        const horizontal = rand() < 0.5
        // Posizione a caso, scelta solo tra quelle in cui la nave non esce dalla griglia:
        // nella direzione in cui si estende, l'ultima partenza utile è SIZE - size.
        const ship = {
          size,
          horizontal,
          // Riga: libera se orizzontale, limitata se verticale.
          r: Math.floor(rand() * (horizontal ? SIZE : SIZE - size + 1)),
          // Colonna: limitata se orizzontale, libera se verticale.
          c: Math.floor(rand() * (horizontal ? SIZE - size + 1 : SIZE)),
        }
        // Se non urta (né tocca, se vietato) le navi già piazzate, la si tiene...
        if (canPlace(ship, ships, adjacent)) {
          ships.push(ship)
          // ...e si passa alla nave successiva.
          break
        }
      }
    }
    // Se tutte le navi sono state piazzate la flotta è pronta; altrimenti (una nave ha
    // esaurito i 200 tentativi, possibile con la regola senza contatto) si riprova da zero.
    if (ships.length === FLEET.length) return ships
  }
}

/** Per ogni nave della flotta (in ordine), se risulta affondata. Gestisce le due navi da 3. */
export function sunkFlags(sunk: { size: number }[]): boolean[] {
  // Dimensioni delle navi affondate ancora da "assegnare" a una nave della flotta.
  const left = sunk.map((s) => s.size)
  // Per ogni nave di FLEET produce true/false.
  return FLEET.map((size) => {
    // Cerca un'affondata della stessa dimensione non ancora assegnata.
    const i = left.indexOf(size)
    // Nessuna: questa nave è ancora a galla.
    if (i < 0) return false
    // Trovata: la toglie dalla lista, così una sola affondata da 3 segna una sola delle
    // due navi da 3 (la prima), e serve una seconda affondata da 3 per segnare l'altra.
    left.splice(i, 1)
    return true
  })
}

/** Mappa cella -> classi scafo per disegnare le navi come un tratto continuo. */
export function hulls(ships: ShipPos[], variant = ''): Record<string, string> {
  // Risultato: chiave "r,c" → stringa di classi CSS.
  const out: Record<string, string> = {}
  // Per ogni nave...
  for (const s of ships) {
    // ...e per ogni sua cella (i = posizione della cella dentro la nave)...
    shipCells(s).forEach(([r, c], i) => {
      // Prima cella → " start" (estremità arrotondata), ultima → " end", le altre nulla.
      const end = i === 0 ? ' start' : i === s.size - 1 ? ' end' : ''
      // Classi finali: "hull" (scafo), "h"/"v" (orientamento), estremità ed eventuale
      // variante (es. per le navi avversarie rivelate). trim() toglie lo spazio finale
      // quando `variant` è vuota.
      out[key(r, c)] = `hull ${s.horizontal ? 'h' : 'v'}${end} ${variant}`.trim()
    })
  }
  return out
}
