// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Componente generico della griglia 10x10, usato sia qui sia per la griglia avversaria.
import { Board } from '../../components/Board'
// Traduzioni.
import { useI18n } from '../../i18n'
// hulls: classi CSS degli scafi per ogni cella; key: chiave "r,c" di una cella.
import { hulls, key } from '../../state/fleet'
// Stato della partita lato client.
import type { GameState } from '../../state/reducer'
// Testi per screen reader dei vari esiti di colpo.
import { CELL_ARIA } from './marks'

/**
 * La tua griglia: navi visibili e colpi subiti.
 * Non è cliccabile (non si spara sulla propria flotta): per questo a Board non passiamo
 * onCell, e Board disegna caselle semplici invece di pulsanti.
 */
export function OwnBoard({ state }: { state: GameState }) {
  // Traduzioni.
  const { t } = useI18n()
  // received: i colpi dell'avversario sulla nostra griglia, per "r,c";
  // lastShot: l'ultimo colpo della partita (di chiunque).
  const { received, lastShot } = state
  // Per ogni cella occupata dalle nostre navi, le classi dello scafo (es. "hull h start"):
  // calcolate una volta qui, poi lette cella per cella in view.
  const mine = hulls(state.myShips)

  return (
    <div className="board-wrap own">
      {/* Titolo visibile sopra la griglia */}
      <h3>{t('yourFleet')}</h3>
      <Board
        // Nome accessibile della griglia, letto dagli screen reader.
        title={t('yourFleet')}
        // view è una funzione che Board chiama per ogni casella (r = riga, c = colonna) per
        // sapere cosa disegnarci: è il modo in cui il genitore decide il contenuto senza che
        // Board conosca le regole del gioco.
        view={(r, c) => {
          // Chiave "r,c" della casella.
          const k = key(r, c)
          // Esito del colpo ricevuto qui, se c'è (undefined = mai colpita).
          const mark = received[k]
          return {
            // Scafo: solo se qui c'è una nostra nave (altrimenti mine[k] è undefined e
            // && restituisce undefined). Se la nave è affondata aggiungiamo la classe
            // 'sunk', che la rende pallida.
            hull: mine[k] && (mark === 'sunk' ? `${mine[k]} sunk` : mine[k]),
            // Il segno del colpo ricevuto (punto, croce...).
            mark,
            // Cerchio "ultimo colpo": solo se l'ultimo tiro è dell'avversario (cioè è
            // caduto sulla nostra griglia) e proprio su questa casella. ?. evita errori
            // quando non è ancora stato sparato nessun colpo (lastShot null).
            last: lastShot?.by === 'opp' && lastShot.r === r && lastShot.c === c,
            // Descrizione per screen reader: l'esito del colpo se colpita, altrimenti
            // "nave" o "acqua".
            aria: mark ? t(CELL_ARIA[mark]) : mine[k] ? t('cellShip') : t('cellWater'),
          }
        }}
      />
    </div>
  )
}
