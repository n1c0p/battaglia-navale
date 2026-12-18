// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n legge dal contesto la funzione di traduzione t.
import { useI18n } from '../i18n'
// Tipo dello stato della partita.
import type { GameState } from '../state/reducer'

/** Props (parametri) del componente, passate dal genitore come attributi JSX. */
interface Props {
  // Stato della partita: servono lo stato della connessione e l'assenza dell'avversario.
  state: GameState
  // Nome dell'avversario da mostrare negli avvisi.
  opponent: string
}

/**
 * Avvisi di connessione: nostra e dell'avversario.
 * Mostra un banner se ci stiamo connettendo o riconnettendo, e uno se l'avversario si è
 * disconnesso (con i secondi che ha a disposizione per tornare).
 */
export function Banners({ state, opponent }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // Il contenitore c'è sempre (anche vuoto); aria-live="polite" fa sì che i lettori di schermo
  // annuncino i banner quando compaiono, senza interrompere ciò che stanno leggendo.
  return (
    <div className="banners" aria-live="polite">
      {/* Connessione caduta: GameSocket sta riprovando da solo. */}
      {state.conn === 'reconnecting' && <p className="banner">{t('reconnecting')}</p>}
      {/* Primo collegamento in corso: banner più discreto (classe "quiet"). */}
      {state.conn === 'connecting' && <p className="banner quiet">{t('connecting')}</p>}
      {/* Avversario disconnesso (opponentAway non null), ma solo a partita non finita. */}
      {state.opponentAway !== null && !state.gameOver && (
        <p className="banner">
          {/* Se il server ha indicato i secondi di attesa (più di 0) li mostra nel testo,
              altrimenti usa la versione breve senza tempo. */}
          {state.opponentAway > 0
            ? t('opponentAway', { nick: opponent, s: state.opponentAway })
            : t('opponentAwayShort', { nick: opponent })}
        </p>
      )}
    </div>
  )
}
