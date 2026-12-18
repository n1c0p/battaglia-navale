// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// t() traduce le chiavi di testo nella lingua corrente.
import { useI18n } from '../../i18n'
// Who = 'you' | 'opp': chi deve tirare.
import type { Who } from '../../state/types'

// Le props (gli "argomenti") che il componente riceve dal genitore Battle.
interface Props {
  // Di chi è il turno; null prima che il server lo comunichi.
  turn: Who | null
  // Nickname dell'avversario, da inserire nei testi.
  opponent: string
}

/**
 * Di chi è il turno; l'evidenziatore passa sul titolo quando tocca a te.
 * L'effetto "evidenziatore" è un'animazione CSS (classe .turn.mine .turn-flag) che parte
 * quando l'elemento compare nella pagina.
 */
export function TurnStatus({ turn, opponent }: Props) {
  // Funzione di traduzione dal contesto della lingua.
  const { t } = useI18n()
  return (
    // La classe 'mine' o 'theirs' cambia lo stile: evidenziato se è il tuo turno, grigio
    // se è dell'avversario.
    <div className={`turn ${turn === 'you' ? 'mine' : 'theirs'}`}>
      {/* key cambia a ogni cambio di turno: per React una key diversa significa "elemento
          nuovo", quindi distrugge il vecchio <h2> e ne crea uno nuovo. Così l'animazione CSS
          riparte da capo ogni volta che il turno passa, invece di partire solo la prima volta.
          Se turn è null usiamo 'none' (??: valore di riserva per null/undefined). */}
      <h2 className="turn-flag" key={turn ?? 'none'}>
        {/* Titolo: "Tocca a te" oppure "Tocca a <nick>" */}
        {turn === 'you' ? t('yourTurn') : t('theirTurn', { nick: opponent })}
      </h2>
      {/* Riga di aiuto sotto il titolo: cosa fare (sparare) o cosa aspettare */}
      <p>{turn === 'you' ? t('yourTurnHint', { nick: opponent }) : t('theirTurnHint')}</p>
    </div>
  )
}
