// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Calcoli sulle griglie in battaglia, condivisi dai componenti di questa schermata.
// Sono funzioni "pure": ricevono dati e restituiscono dati, senza toccare React né il DOM;
// così si possono testare da sole e riusare in EnemyBoard, OwnBoard e Battle.

// Key è il tipo delle chiavi di traduzione (es. 'cellMiss'): usarlo qui fa sì che TypeScript
// segnali errore se scriviamo una chiave che non esiste nei dizionari.
import type { Key } from '../../i18n'
// halo: celle attorno a un gruppo di celle; key: "r,c" come stringa; shipCells: celle di una nave.
import { halo, key, shipCells } from '../../state/fleet'
// Tipi del protocollo: esito di fine partita, posizione di una nave, esito di un colpo,
// nave affondata (con l'elenco delle sue celle).
import type { GameOver, ShipPos, ShotOutcome, SunkShip } from '../../state/types'

/**
 * Testo per gli screen reader di una casella colpita.
 * Record<ShotOutcome, Key> obbliga ad avere una voce per ogni esito possibile
 * (miss, hit, sunk): se un giorno se ne aggiungesse uno, TypeScript ci avviserebbe.
 * Il valore è una chiave di traduzione, non il testo, così la lingua resta scelta dall'utente.
 */
export const CELL_ARIA: Record<ShotOutcome, Key> = {
  // colpo in acqua
  miss: 'cellMiss',
  // colpo a segno su una nave non ancora affondata
  hit: 'cellHit',
  // cella di una nave affondata
  sunk: 'cellSunk',
}

/**
 * Nave affondata (celle) -> posizione (prua, orientamento), per disegnarne la sagoma.
 * Il server, quando una nave affonda, manda solo l'elenco delle sue celle; per disegnare
 * lo scafo con hulls() serve invece la forma "prua + lunghezza + orientamento".
 */
export function sunkToShip(s: SunkShip): ShipPos {
  // Tutte le righe delle celle (ogni cella è una coppia [riga, colonna]; prendiamo la prima).
  const rs = s.cells.map(([r]) => r)
  // Tutte le colonne delle celle (saltiamo il primo elemento della coppia con la virgola).
  const cs = s.cells.map(([, c]) => c)
  // La prua è la cella più in alto a sinistra: riga minima e colonna minima.
  // La nave è orizzontale se tutte le celle stanno sulla stessa riga: un Set elimina i
  // duplicati, quindi se contiene un solo valore le righe sono tutte uguali.
  return { size: s.size, r: Math.min(...rs), c: Math.min(...cs), horizontal: new Set(rs).size === 1 }
}

/**
 * A fine partita: le navi avversarie rimaste a galla (le affondate hanno già la sagoma).
 * Durante la partita il client non conosce le navi nemiche: il server le rivela solo nel
 * messaggio di fine partita (gameOver.opponent_ships). Queste navi verranno disegnate
 * tratteggiate ("fantasma") sulla griglia avversaria.
 */
export function shipsAfloat(
  // null finché la partita è in corso
  gameOver: GameOver | null,
  // i nostri colpi sulla griglia avversaria, indicizzati per "r,c"
  fired: Record<string, ShotOutcome>,
): ShipPos[] {
  // Se la partita non è finita (o il server non ha mandato le navi) partiamo da un elenco
  // vuoto grazie a ?. e ??; altrimenti teniamo solo le navi non affondate.
  return (gameOver?.opponent_ships ?? []).filter(
    // Una nave è affondata se TUTTE le sue celle risultano 'sunk' fra i nostri colpi:
    // la escludiamo (il ! nega) perché la sua sagoma è già disegnata come affondata.
    (s) => !shipCells(s).every(([r, c]) => fired[key(r, c)] === 'sunk'),
  )
}

/**
 * Navi non a contatto: attorno a una nave affondata c'è solo acqua.
 * Con la regola "le navi non si toccano" (adjacent = false) le celle intorno a una nave
 * affondata, diagonali comprese, non possono contenere altre navi: sono acqua certa
 * e la griglia le mostra con un cerchietto vuoto ("known"), così non si spreca un colpo.
 */
export function knownWater(adjacent: boolean, sunk: SunkShip[]): Set<string> {
  // Se le navi possono toccarsi non sappiamo nulla: insieme vuoto.
  // Altrimenti: uniamo le celle di tutte le navi affondate (flatMap), calcoliamo l'alone
  // attorno ad esse e trasformiamo ogni cella nella chiave "r,c". Il Set permette poi
  // di chiedere velocemente water.has(k) per ogni casella.
  // Nota: l'alone può includere celle fuori griglia, ma nessuna casella le chiederà mai.
  return new Set(adjacent ? [] : halo(sunk.flatMap((s) => s.cells)).map(([r, c]) => key(r, c)))
}
