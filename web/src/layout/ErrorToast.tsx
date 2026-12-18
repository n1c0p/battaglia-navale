// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n legge dal contesto la funzione di traduzione t.
import { useI18n } from '../i18n'
// errKey trasforma un codice d'errore del server nella chiave del testo tradotto.
import { errKey } from '../i18n/errors'

/** Props del componente. */
interface Props {
  // Codice d'errore inviato dal server (per esempio "room_not_found").
  code: string
  // Funzione chiamata quando l'utente chiude il messaggio.
  onClose: () => void
}

/**
 * Messaggio d'errore temporaneo in basso.
 * Viene mostrato da App solo quando c'è un errore; sparisce da solo dopo 6 secondi (timer in
 * useGame) oppure subito premendo il pulsante di chiusura.
 */
export function ErrorToast({ code, onClose }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // role="alert" fa annunciare subito il messaggio ai lettori di schermo.
  return (
    <div className="toast" role="alert">
      {/* Testo dell'errore tradotto; i codici sconosciuti diventano un errore generico. */}
      <p>{t(errKey(code))}</p>
      {/* Pulsante "Chiudi": al clic chiama onClose ricevuta dal genitore. */}
      <button onClick={onClose}>{t('close')}</button>
    </div>
  )
}
