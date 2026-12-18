// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Pulsante "Abbandona" con conferma.
import { LeaveButton } from '../../components/LeaveButton'
// Pulsante + finestra di legenda (segni e regole).
import { Legend } from '../../components/Legend'
// Traduzioni.
import { useI18n } from '../../i18n'
// label(r, c) trasforma riga/colonna nella sigla leggibile, es. (0, 4) -> "A5".
import { label } from '../../state/fleet'
// Stato della partita lato client.
import type { GameState } from '../../state/reducer'
// Griglia avversaria (dove si spara).
import { EnemyBoard } from './EnemyBoard'
// Pannello di fine partita.
import { GameOverPanel } from './GameOverPanel'
// Navi nemiche rimaste a galla a fine partita.
import { shipsAfloat } from './marks'
// La nostra griglia.
import { OwnBoard } from './OwnBoard'
// Indicatore di turno.
import { TurnStatus } from './TurnStatus'

// Props ricevute dal componente App.
interface Props {
  // Tutto lo stato della partita.
  state: GameState
  // Nickname dell'avversario.
  opponent: string
  // Callback: spara su (riga, colonna); App invierà il messaggio al server.
  onShoot: (r: number, c: number) => void
  // Callback: chiede o accetta la rivincita.
  onRematch: () => void
  // Callback: abbandona la partita / torna alla lobby.
  onLeave: () => void
}

/**
 * Schermata di battaglia: stato del turno (o esito), le due griglie, abbandono.
 * È un componente di sola composizione: non ha stato proprio, riceve tutto dalle props e
 * distribuisce i pezzi ai componenti figli.
 */
export function Battle({ state, opponent, onShoot, onRematch, onLeave }: Props) {
  // Traduzioni.
  const { t } = useI18n()
  // Estraiamo i due campi usati più volte: esito (null se in corso) e ultimo colpo.
  const { gameOver, lastShot } = state

  // Frase che descrive l'ultimo colpo (es. "Hai sparato in B7: colpito").
  // Se non c'è ancora un colpo, lastShot è null e && fa valere announce null.
  const announce =
    lastShot &&
    // Due frasi diverse a seconda di chi ha sparato: noi o l'avversario.
    t(lastShot.by === 'you' ? 'shotYou' : 'shotOpp', {
      // nome dell'avversario, usato nella frase "<nick> ha sparato..."
      nick: opponent,
      // la casella in forma leggibile, es. "B7"
      cell: label(lastShot.r, lastShot.c),
      // l'esito tradotto (miss/hit/sunk sono anche chiavi di traduzione)
      result: t(lastShot.result),
    })

  return (
    <section className="battle">
      {/* aria-live="polite": quando il contenuto di questa zona cambia, gli screen reader lo
          leggono ad alta voce appena hanno finito la frase in corso. Così chi non vede lo
          schermo sa di chi è il turno, l'esito dei colpi e la fine della partita */}
      <div className="status" aria-live="polite">
        {/* Rendering condizionale con ternario: a partita finita il pannello dell'esito,
            altrimenti l'indicatore di turno */}
        {gameOver ? (
          <GameOverPanel
            gameOver={gameOver}
            state={state}
            opponent={opponent}
            // Calcoliamo qui se ci sono navi nemiche mai affondate, per l'avviso sulle
            // sagome tratteggiate.
            someAfloat={shipsAfloat(gameOver, state.fired).length > 0}
            onRematch={onRematch}
            onLeave={onLeave}
          />
        ) : (
          <TurnStatus turn={state.turn} opponent={opponent} />
        )}
        {/* Durante la partita, la frase sull'ultimo colpo (a fine partita la sostituisce
            l'esito) */}
        {!gameOver && <p className="last-shot">{announce}</p>}
        <div className="rule-line">
          {/* Promemoria della regola della stanza: le navi possono toccarsi oppure no.
              {' '} inserisce uno spazio, che JSX altrimenti eliminerebbe fra due elementi */}
          {t(state.adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}{' '}
          {/* Link alla legenda; riceve la regola per mostrare anche il segno "acqua certa" */}
          <Legend adjacent={state.adjacent} />
        </div>
      </div>

      <div className="boards">
        {/* Le due griglie affiancate: prima quella avversaria (dove si gioca), poi la nostra */}
        <EnemyBoard state={state} opponent={opponent} onShoot={onShoot} />
        <OwnBoard state={state} />
      </div>

      {/* Il pulsante "Abbandona" serve solo a partita in corso; dopo c'è "Nuova partita" */}
      {!gameOver && <LeaveButton onLeave={onLeave} />}
    </section>
  )
}
