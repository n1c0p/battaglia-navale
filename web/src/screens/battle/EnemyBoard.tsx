// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Componente generico della griglia 10x10.
import { Board } from '../../components/Board'
// Traduzioni.
import { useI18n } from '../../i18n'
// hulls: classi CSS degli scafi per cella; key: chiave "r,c".
import { hulls, key } from '../../state/fleet'
// Stato della partita lato client.
import type { GameState } from '../../state/reducer'
// Elenco delle navi nemiche, con quelle affondate barrate.
import { EnemyFleetList } from './EnemyFleetList'
// Calcoli condivisi: testi aria, acqua certa, navi a galla, conversione nave affondata.
import { CELL_ARIA, knownWater, shipsAfloat, sunkToShip } from './marks'

// Props ricevute da Battle.
interface Props {
  // Stato della partita.
  state: GameState
  // Nickname dell'avversario (per il titolo).
  opponent: string
  // Callback chiamata con riga e colonna quando si spara su una casella.
  onShoot: (r: number, c: number) => void
}

/**
 * Griglia avversaria: si spara qui; si vedono solo colpi, affondate e, a fine partita, il resto.
 * Il client non conosce le navi nemiche finché la partita è in corso: sa solo l'esito dei
 * propri colpi e le navi che ha affondato (il server manda le loro celle).
 */
export function EnemyBoard({ state, opponent, onShoot }: Props) {
  // Traduzioni.
  const { t } = useI18n()
  // turn: di chi è il turno; gameOver: esito (null se in corso);
  // fired: i nostri colpi per "r,c"; lastShot: l'ultimo colpo della partita.
  const { turn, gameOver, fired, lastShot } = state
  // Sagome pallide delle navi nemiche affondate: prima convertiamo celle -> posizione
  // (sunkToShip), poi calcoliamo le classi CSS con la variante 'sunk'.
  const sunkHulls = hulls(state.oppSunk.map(sunkToShip), 'sunk')
  // A fine partita, sagome tratteggiate ('ghost') delle navi mai affondate; durante la
  // partita shipsAfloat restituisce [] e questa mappa è vuota.
  const ghosts = hulls(shipsAfloat(gameOver, fired), 'ghost')
  // Celle di acqua certa attorno alle navi affondate (solo se le navi non si toccano).
  const water = knownWater(state.adjacent, state.oppSunk)
  // Titolo "Flotta di <nick>", usato sia per l'intestazione sia per l'aria-label.
  const title = t('theirFleet', { nick: opponent })

  return (
    <div className="board-wrap enemy">
      {/* Intestazione visibile */}
      <h3>{title}</h3>
      <Board
        // Nome accessibile della griglia.
        title={title}
        // La classe 'armed' (solo nel nostro turno) evidenzia le caselle cliccabili al
        // passaggio del mouse: segnale visivo che si può sparare.
        className={turn === 'you' ? 'armed' : ''}
        // Passare onCell rende la griglia interattiva: le caselle diventano pulsanti.
        onCell={onShoot}
        // Una casella è cliccabile solo se: è il nostro turno, la partita non è finita e
        // non ci abbiamo già sparato (!fired[...] è vero se non c'è un esito registrato).
        canClick={(r, c) => turn === 'you' && !gameOver && !fired[key(r, c)]}
        // Board chiama view per ogni casella per sapere cosa disegnarci.
        view={(r, c) => {
          // Chiave "r,c" della casella.
          const k = key(r, c)
          // Esito del nostro colpo qui, se abbiamo già sparato.
          const mark = fired[k]
          return {
            // Scafo: quello di una nave affondata se c'è, altrimenti (??) quello di una
            // nave fantasma rivelata a fine partita, altrimenti niente.
            hull: sunkHulls[k] ?? ghosts[k],
            // Segno: il nostro colpo se c'è; se no, il cerchietto vuoto dell'acqua certa;
            // se no nulla.
            mark: mark ?? (water.has(k) ? 'known' : undefined),
            // Cerchio "ultimo colpo": solo se l'ultimo tiro è nostro (quindi è caduto su
            // questa griglia) e proprio su questa casella. ?. gestisce lastShot null.
            last: lastShot?.by === 'you' && lastShot.r === r && lastShot.c === c,
            // Testo per screen reader, scelto con ternari annidati in ordine di priorità:
            aria: mark
              // 1) colpita: acqua, colpito o affondato
              ? t(CELL_ARIA[mark])
              : ghosts[k]
                // 2) nave rivelata a fine partita
                ? t('cellRevealed')
                : water.has(k)
                  // 3) acqua certa, inutile spararci
                  ? t('cellKnownWater')
                  // 4) casella ignota
                  : t('cellWater'),
          }
        }}
      />
      {/* Sotto la griglia, l'elenco delle navi nemiche con quelle affondate barrate */}
      <EnemyFleetList sunk={state.oppSunk} />
    </div>
  )
}
