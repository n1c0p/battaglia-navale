// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useState: stato locale del componente; FormEvent: tipo dell'evento di invio di un form.
import { useState, type FormEvent } from 'react'
// useI18n restituisce t(), la funzione che traduce i testi nella lingua scelta.
import { useI18n } from '../../i18n'
// Sottocomponenti della lobby, ognuno nel proprio file.
import { JoinForm } from './JoinForm'
import { LevelChoice } from './LevelChoice'
import { NickField } from './NickField'
import { RuleChoice } from './RuleChoice'

// Props passate da App: dati da mostrare e callback per avviare le partite.
interface Props {
  // nome del giocatore; lo stato vive in App perché serve anche alle altre schermate
  nick: string
  // aggiorna il nome nello stato di App
  setNick: (n: string) => void
  // codice della stanza se si è arrivati da un link d'invito /r/CODICE, altrimenti null
  invite: string | null
  // true quando i bottoni vanno bloccati (es. connessione non pronta)
  disabled: boolean
  // avvia una partita contro il computer con livello e regola scelti
  onAi: (level: number, adjacent: boolean) => void
  // crea una stanza online con la regola scelta
  onCreate: (adjacent: boolean) => void
  // entra in una stanza online esistente col codice di 5 caratteri
  onJoin: (code: string) => void
}

/**
 * Schermata iniziale: nome, regola, partita contro il computer o online.
 *
 * Due varianti:
 * - con `invite` (link /r/CODICE) mostra un modulo breve con solo il nome e "Unisciti";
 * - altrimenti la lobby completa: nome, regola delle navi che si toccano, livello dell'IA
 *   (1-4), creazione di una partita online o ingresso con un codice.
 * Ogni azione passa da `withNick`, che blocca tutto finché il nome è vuoto.
 */
export function Lobby({ nick, setNick, invite, disabled, onAi, onCreate, onJoin }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // Livello dell'IA scelto; parte da 2 come valore predefinito ragionevole.
  const [level, setLevel] = useState(2)
  // Regola della stanza: true = le navi possono toccarsi (predefinito).
  const [adjacent, setAdjacent] = useState(true)
  // Diventa true quando si prova a giocare senza nome: fa comparire l'errore sul campo.
  const [missingNick, setMissingNick] = useState(false)

  // Funzione "avvolgente": riceve l'azione fn e restituisce un gestore di evento che
  // prima controlla il nome e solo se c'è esegue fn. L'evento è facoltativo (e?) perché
  // il gestore è usato sia come onSubmit dei form sia come onClick di un bottone.
  const withNick = (fn: () => void) => (e?: FormEvent) => {
    // Impedisce al form di fare il comportamento predefinito del browser (ricaricare la
    // pagina inviando i dati): qui la navigazione la gestisce l'app.
    e?.preventDefault()
    // Il nome è vuoto o fatto solo di spazi?
    if (!nick.trim()) {
      // mostra il messaggio d'errore sotto il campo
      setMissingNick(true)
      // sposta il cursore nel campo del nome, così l'utente può scriverlo subito
      document.getElementById('nick')?.focus()
      // e non esegue l'azione
      return
    }
    // Nome presente: esegue l'azione richiesta (partita IA, crea o unisciti).
    fn()
  }

  // Il campo del nome è preparato una volta sola qui come elemento JSX in una variabile,
  // perché compare in entrambe le varianti della schermata.
  const nickField = (
    <NickField
      nick={nick}
      missing={missingNick}
      // a ogni modifica salva il nome in App e toglie l'eventuale errore
      onChange={(n) => {
        setNick(n)
        setMissingNick(false)
      }}
    />
  )

  // Variante "invito": si è aperto un link /r/CODICE, basta il nome per entrare.
  if (invite) {
    return (
      <section className="lobby">
        {/* Frase che dice in quale stanza si sta per entrare */}
        <p className="lede">{t('invitedTo', { code: invite })}</p>
        {/* Al submit controlla il nome e poi entra nella stanza dell'invito */}
        <form onSubmit={withNick(() => onJoin(invite))}>
          {nickField}
          {/* Bottone di invio del form (tipo submit predefinito) */}
          <button className="primary" disabled={disabled}>
            {t('join')}
          </button>
        </form>
      </section>
    )
  }

  // Variante completa della lobby.
  return (
    <section className="lobby">
      {/* Frase di presentazione del gioco */}
      <p className="lede">{t('tagline')}</p>
      {nickField}
      {/* Scelta della regola: setAdjacent viene passato direttamente come callback */}
      <RuleChoice adjacent={adjacent} onChange={setAdjacent} />

      {/* Blocco "contro il computer": è un form, così anche Invio avvia la partita */}
      <form className="block" onSubmit={withNick(() => onAi(level, adjacent))}>
        <h2>{t('vsAi')}</h2>
        {/* Scelta del livello 1-4 */}
        <LevelChoice level={level} onChange={setLevel} />
        {/* Invia il form: avvia la partita contro l'IA */}
        <button className="primary" disabled={disabled}>
          {t('play')}
        </button>
      </form>

      {/* Blocco "contro un amico" online */}
      <div className="block">
        <h2>{t('vsFriend')}</h2>
        {/* Crea una stanza nuova: fuori da un form usa onClick (preventDefault innocuo) */}
        <button className="primary" disabled={disabled} onClick={withNick(() => onCreate(adjacent))}>
          {t('createOnline')}
        </button>
        {/* Ingresso con codice: JoinForm passa il codice e riceve il gestore protetto dal
            controllo sul nome */}
        <JoinForm disabled={disabled} onSubmit={(code) => withNick(() => onJoin(code))} />
      </div>
    </section>
  )
}
