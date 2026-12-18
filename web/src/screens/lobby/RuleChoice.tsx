// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n restituisce t(), la funzione che traduce le chiavi di testo.
import { useI18n } from '../../i18n'

// Props passate dalla Lobby.
interface Props {
  // true = le navi possono toccarsi, false = serve almeno una casella d'acqua tra loro
  adjacent: boolean
  // callback chiamata quando l'utente cambia la regola
  onChange: (adjacent: boolean) => void
}

/**
 * Scelta della regola: le navi possono toccarsi?
 *
 * Vale per la stanza che si crea (partita contro l'IA o partita online creata da noi);
 * chi entra con un codice gioca con la regola scelta dal creatore. Sono due radio
 * controllati (Sì / No) più una riga di spiegazione che cambia con la scelta.
 */
export function RuleChoice({ adjacent, onChange }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  return (
    // Frammento (<>...</>): raggruppa due elementi senza aggiungere un div in più al DOM.
    <>
      {/* fieldset raggruppa i due radio come una sola domanda per gli screen reader */}
      <fieldset className="choices rule-choice">
        {/* La domanda, visibile, fa da titolo del gruppo */}
        <legend>{t('ruleQuestion')}</legend>
        {/* Due opzioni: true (Sì) e false (No). La key deve essere una stringa o un numero
            unico nella lista, quindi il booleano viene convertito con String() */}
        {[true, false].map((v) => (
          // 'chosen' evidenzia l'opzione selezionata
          <label key={String(v)} className={adjacent === v ? 'chosen' : ''}>
            {/* Radio dell'opzione */}
            <input
              type="radio"
              // stesso name: il browser permette una sola scelta nel gruppo
              name="adjacent"
              // selezionato se coincide con la regola corrente del padre
              checked={adjacent === v}
              // comunica al padre la nuova regola
              onChange={() => onChange(v)}
            />
            {/* Testo dell'opzione: "Sì" o "No" tradotti */}
            {t(v ? 'ruleTouchYes' : 'ruleTouchNo')}
          </label>
        ))}
      </fieldset>
      {/* Spiegazione breve della regola scelta, aggiornata a ogni cambio */}
      <p className="hint rule-hint">{t(adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}</p>
    </>
  )
}
