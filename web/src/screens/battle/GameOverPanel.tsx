// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n dà t() per tradurre; Key è il tipo delle chiavi di traduzione valide.
import { useI18n, type Key } from '../../i18n'
// Stato completo della partita lato client (turno, colpi, rivincita, ecc.).
import type { GameState } from '../../state/reducer'
// Messaggio di fine partita del server: vincitore, motivo, navi avversarie.
import type { GameOver } from '../../state/types'

// Motivo di fine partita (come lo chiama il server) -> inizio della chiave di traduzione.
// La chiave completa si ottiene aggiungendo 'Won' o 'Lost' (es. 'reasonAllSunkWon'),
// perché lo stesso motivo si racconta in modo diverso a chi vince e a chi perde.
// all_sunk: tutte le navi affondate; resign: qualcuno ha abbandonato; timeout: tempo scaduto.
const REASON = { all_sunk: 'reasonAllSunk', resign: 'reasonResign', timeout: 'reasonTimeout' }

// Le props che Battle passa a questo pannello.
interface Props {
  // Esito ricevuto dal server (qui non è mai null: il pannello si mostra solo a fine partita).
  gameOver: GameOver
  // Stato della partita, per leggere le informazioni sulla rivincita.
  state: GameState
  // Nickname dell'avversario per i testi.
  opponent: string
  // true se restano navi nemiche mai affondate, ora mostrate tratteggiate sulla griglia.
  someAfloat: boolean
  // Callback: chiede (o accetta) la rivincita.
  onRematch: () => void
  // Callback: torna alla lobby per una nuova partita.
  onLeave: () => void
}

/**
 * Esito della partita, rivincita e ritorno alla lobby.
 * Mostra: titolo (vinto/perso), motivo, eventuale suggerimento sulle navi rivelate,
 * lo stato della rivincita (offerta dall'avversario, inviata da te, avversario uscito)
 * e i pulsanti.
 */
export function GameOverPanel({ gameOver, state, opponent, someAfloat, onRematch, onLeave }: Props) {
  // Traduzioni.
  const { t } = useI18n()
  // Abbiamo vinto? Il server dice chi ha vinto dal nostro punto di vista ('you' o 'opp').
  const won = gameOver.winner === 'you'
  return (
    // La classe 'won' o 'lost' decide lo stile: chi vince ha il titolo evidenziato.
    <div className={`result ${won ? 'won' : 'lost'}`}>
      {/* Titolo grande: "Hai vinto!" o "Hai perso" */}
      <h2 className="turn-flag">{t(won ? 'won' : 'lost')}</h2>
      {/* Motivo: componiamo la chiave (es. 'reasonResign' + 'Won') con una template string.
          "as Key" dice a TypeScript di fidarsi: una stringa costruita al volo non può essere
          verificata da solo, ma tutte le combinazioni esistono nei dizionari */}
      <p>{t(`${REASON[gameOver.reason]}${won ? 'Won' : 'Lost'}` as Key, { nick: opponent })}</p>
      {/* Solo se ci sono navi nemiche rimaste a galla: spiega che ora sono mostrate
          tratteggiate sulla griglia avversaria */}
      {someAfloat && <p className="hint">{t('revealHint', { nick: opponent })}</p>}
      {/* Stato della rivincita: una catena di ternari (if / else if / else) dentro il JSX */}
      {state.opponentGone ? (
        // 1) L'avversario ha lasciato la stanza: la rivincita non è più possibile.
        // Se però la partita è finita proprio perché ha abbandonato (resign), il motivo
        // lo dice già: non ripetiamo il messaggio (&& non disegna nulla se falso).
        gameOver.reason !== 'resign' && <p>{t('opponentLeft', { nick: opponent })}</p>
      ) : state.rematchSent ? (
        // 2) Abbiamo già chiesto la rivincita: aspettiamo la risposta dell'avversario.
        <p>{t('rematchWaiting', { nick: opponent })}</p>
      ) : (
        // 3) Altrimenti, se l'avversario ce l'ha proposta, lo diciamo; se no, niente.
        state.rematchOffered && <p>{t('rematchOffered', { nick: opponent })}</p>
      )}
      <div className="actions">
        {/* Il pulsante rivincita ha senso solo se l'avversario è ancora presente e non
            l'abbiamo già chiesta (altrimenti cliccarlo non avrebbe effetto) */}
        {!state.opponentGone && !state.rematchSent && (
          // onClick riceve la funzione passata dal genitore: React la chiama al clic.
          <button className="primary" onClick={onRematch}>
            {/* Se l'avversario l'ha già offerta il pulsante la "accetta", altrimenti la chiede:
                l'azione verso il server è la stessa, cambia solo il testo */}
            {state.rematchOffered ? t('acceptRematch') : t('rematch')}
          </button>
        )}
        {/* Sempre disponibile: torna alla lobby per una nuova partita */}
        <button onClick={onLeave}>{t('newGame')}</button>
      </div>
    </div>
  )
}
