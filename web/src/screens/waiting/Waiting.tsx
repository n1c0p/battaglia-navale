// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useState: stato locale del componente che sopravvive ai re-render.
import { useState } from 'react'
// useI18n restituisce t(), la funzione che traduce i testi.
import { useI18n } from '../../i18n'

/**
 * Attesa dell'avversario in una partita online appena creata.
 *
 * Mostra il codice della stanza (5 caratteri) e il link d'invito /r/CODICE da mandare
 * all'amico, con un bottone che lo copia negli appunti. Props: `code` è il codice della
 * stanza, `onCancel` annulla l'attesa e torna alla lobby.
 */
export function Waiting({ code, onCancel }: { code: string; onCancel: () => void }) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // Diventa true dopo una copia riuscita: il bottone mostra "Link copiato".
  const [copied, setCopied] = useState(false)
  // Link d'invito completo: indirizzo del sito attuale (location.origin) + /r/ + codice.
  const link = `${location.origin}/r/${code}`

  // Copia il link negli appunti; è async perché l'API degli appunti restituisce una Promise.
  async function copy() {
    try {
      // Scrive il link negli appunti di sistema (può fallire senza permesso o fuori da HTTPS).
      await navigator.clipboard.writeText(link)
      // Copia riuscita: cambia il testo del bottone.
      setCopied(true)
    } catch {
      // senza permesso: il link resta selezionabile a mano
    }
  }

  return (
    <section className="waiting">
      {/* Titolo della schermata */}
      <h2>{t('waitingTitle')}</h2>
      {/* Spiegazione: manda il codice o il link all'avversario */}
      <p>{t('waitingHint')}</p>
      {/* Codice della stanza in grande. aria-label sostituisce il testo per gli screen
          reader: le lettere separate da spazi (A B C 1 2) vengono lette una alla volta
          invece che come una parola */}
      <p className="room-code" aria-label={`${t('code')}: ${code.split('').join(' ')}`}>
        {code}
      </p>
      {/* Link d'invito cliccabile, che si può anche selezionare e copiare a mano */}
      <p className="invite-link">
        <a href={link}>{link}</a>
      </p>
      <div className="actions">
        {/* Copia il link; il testo cambia dopo la copia riuscita */}
        <button className="primary" onClick={copy}>
          {copied ? t('linkCopied') : t('copyLink')}
        </button>
        {/* Annulla l'attesa: il padre lascia la stanza e torna alla lobby */}
        <button onClick={onCancel}>{t('cancel')}</button>
      </div>
      {/* role="status" è una regione "live": gli screen reader annunciano il messaggio di
          attesa senza spostare il focus */}
      <p className="pending" role="status">
        {t('waitingOpponent')}
      </p>
    </section>
  )
}
