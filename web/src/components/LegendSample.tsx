// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri

/**
 * Props di una casella dimostrativa della legenda. Tutte facoltative (il ?), così si
 * possono combinare: solo un segno, solo uno scafo, entrambi, oppure il cerchio "ultimo colpo".
 * È esportata perché Legend la usa per descrivere le sue righe.
 */
export interface LegendSampleProps {
  // Variante dello scafo da aggiungere alle classi ('' = nave normale, 'sunk', 'ghost');
  // se assente non si disegna nessuna nave.
  hull?: string
  // Segno del colpo: 'miss', 'hit', 'sunk' o 'known' (acqua certa).
  mark?: string
  // true = disegna il cerchio che indica l'ultimo colpo.
  last?: boolean
}

/**
 * Una casella dimostrativa con gli stessi segni della griglia.
 * Usa le stesse classi CSS delle caselle vere (cell, hull, mark), quindi il disegno nella
 * legenda è identico a quello della partita senza duplicare stili.
 */
export function LegendSample({ hull, mark, last }: LegendSampleProps) {
  return (
    // <span> invece di <div> perché sta dentro una riga di testo (<li>).
    // La classe 'last' viene aggiunta solo se richiesta (template string con ternario).
    // aria-hidden="true" nasconde il disegno agli screen reader: il significato
    // è già detto dal testo accanto, leggerlo due volte sarebbe solo rumore.
    <span className={`cell sample ${last ? 'last' : ''}`} aria-hidden="true">
      {/* Rendering condizionale: con "condizione && <elemento>" React disegna l'elemento
          solo se la condizione è vera. Qui si confronta con undefined e non si usa la
          semplice verità, perché hull = '' (stringa vuota, nave normale) è "falsy" ma deve
          comunque disegnare lo scafo. "h" = orizzontale: un pezzo di tratto in orizzontale. */}
      {hull !== undefined && <span className={`hull h ${hull}`} />}
      {/* Il segno del colpo, sopra lo scafo (se c'è): la classe decide la forma */}
      {mark && <span className={`mark ${mark}`} />}
    </span>
  )
}
