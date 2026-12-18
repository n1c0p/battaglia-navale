// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n legge dal contesto la funzione di traduzione t.
import { useI18n } from '../i18n'

/**
 * La partita è stata ripresa in un'altra scheda: questa si ferma.
 * Quando un'altra scheda invia `resume` con lo stesso token, il server chiude questa
 * connessione con il codice 4000; GameSocket non si riconnette e App mostra questo overlay,
 * che copre la pagina e impedisce di continuare a giocare qui.
 */
export function ReplacedOverlay() {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // role="alertdialog" e aria-labelledby: per i lettori di schermo è una finestra di avviso
  // il cui testo è il paragrafo con id "replaced-msg".
  return (
    <div className="overlay" role="alertdialog" aria-labelledby="replaced-msg">
      {/* Spiegazione di cosa è successo. */}
      <p id="replaced-msg">{t('replaced')}</p>
      {/* "Usa questa scheda": ricarica la pagina, che al riavvio invia di nuovo resume e
          si riprende la partita (stavolta sarà l'altra scheda a fermarsi). autoFocus mette
          subito il focus sul pulsante, così basta premere Invio. */}
      <button className="primary" autoFocus onClick={() => location.reload()}>
        {t('useThisTab')}
      </button>
    </div>
  )
}
