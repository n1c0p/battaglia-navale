// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n restituisce t(), la funzione che traduce le chiavi di testo nella lingua scelta.
import { useI18n } from '../../i18n'

// Props passate dalla Lobby.
interface Props {
  // nome attuale del giocatore (lo stato vive nel padre)
  nick: string
  // true se l'utente ha provato a giocare senza nome: va mostrato l'errore
  missing: boolean
  // callback chiamata a ogni modifica del testo
  onChange: (nick: string) => void
}

/**
 * Campo del nome, con l'errore se si prova a giocare senza.
 *
 * Il nome (da 1 a 20 caratteri) è obbligatorio prima di giocare: il controllo lo fa la
 * Lobby, che qui passa `missing` per mostrare il messaggio d'errore. L'input è controllato:
 * il valore arriva dalla prop `nick` e ogni modifica risale al padre con `onChange`.
 */
export function NickField({ nick, missing, onChange }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  return (
    <div className="field nick-field">
      {/* Etichetta collegata all'input con id "nick" (htmlFor = for dell'HTML) */}
      <label htmlFor="nick">{t('nick')}</label>
      {/* Campo di testo del nome */}
      <input
        // id usato dall'etichetta e dalla Lobby per dare il focus al campo in caso d'errore
        id="nick"
        // input controllato: il testo mostrato è sempre quello della prop
        value={nick}
        // il server accetta nomi lunghi al massimo 20 caratteri
        maxLength={20}
        // suggerisce al browser di proporre un soprannome salvato
        autoComplete="nickname"
        // testo grigio di esempio mostrato quando il campo è vuoto
        placeholder={t('nickPlaceholder')}
        // se c'è l'errore, collega il campo al paragrafo "nick-err": lo screen reader
        // leggerà il messaggio insieme al campo; senza errore l'attributo non viene messo
        aria-describedby={missing ? 'nick-err' : undefined}
        // segnala alle tecnologie assistive che il valore attuale non è valido
        aria-invalid={missing}
        // passa al padre il nuovo testo a ogni tasto premuto
        onChange={(e) => onChange(e.target.value)}
      />
      {/* Rendering condizionale: con "missing && (...)" il paragrafo d'errore esiste
          solo quando missing è true, altrimenti React non disegna nulla */}
      {missing && (
        // id richiamato da aria-describedby sull'input
        <p id="nick-err" className="field-error">
          {t('nickRequired')}
        </p>
      )}
    </div>
  )
}
