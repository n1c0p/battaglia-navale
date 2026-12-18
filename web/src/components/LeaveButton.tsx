// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n dà accesso alla funzione t() che traduce una chiave nella lingua scelta.
import { useI18n } from '../i18n'

/**
 * Abbandona la partita, dopo una conferma (conta come sconfitta).
 * Riceve come "prop" (parametro del componente) la callback onLeave: il pulsante non sa
 * cosa succede quando si esce, lo decide il componente genitore che la passa.
 */
export function LeaveButton({ onLeave }: { onLeave: () => void }) {
  // Prendiamo t() dal contesto della lingua.
  const { t } = useI18n()
  // Il componente restituisce JSX: la descrizione dell'HTML che React mette nella pagina.
  return (
    // onClick: alla pressione apriamo la finestra di conferma nativa del browser.
    // window.confirm restituisce true solo se l'utente preme OK; con && la chiamata a
    // onLeave() avviene solo in quel caso: uscire per sbaglio costerebbe la partita.
    <button className="leave" onClick={() => window.confirm(t('leaveConfirm')) && onLeave()}>
      {/* Testo del pulsante ("Abbandona"), tradotto */}
      {t('leave')}
    </button>
  )
}
