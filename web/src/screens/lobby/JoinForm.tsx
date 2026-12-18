// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useState: hook di React che dà al componente una variabile di stato che sopravvive ai
// re-render; FormEvent è solo il tipo TypeScript dell'evento di invio di un form.
import { useState, type FormEvent } from 'react'
// useI18n: hook del progetto che restituisce la funzione t() per tradurre i testi.
import { useI18n } from '../../i18n'

// Props: i parametri che il componente padre (Lobby) passa a questo componente.
interface Props {
  // true mentre non si può agire (es. connessione al server non pronta): disattiva il bottone.
  disabled: boolean
  // Callback "a due stadi": riceve il codice e restituisce il gestore dell'evento submit.
  // Così il padre può avvolgerla nel controllo del nome (withNick) prima di unirsi.
  onSubmit: (code: string) => (e?: FormEvent) => void
}

/**
 * Ingresso in una partita online con il codice di 5 caratteri.
 *
 * Il campo è un "input controllato": il suo valore vive nello stato `code` di React e ogni
 * tasto premuto passa da onChange, che normalizza il testo (maiuscole, solo lettere e cifre).
 * Il bottone "Unisciti" si abilita solo quando il codice ha esattamente 5 caratteri.
 */
export function JoinForm({ disabled, onSubmit }: Props) {
  // Prende la funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // Stato locale con il codice digitato, inizialmente vuoto; setCode lo aggiorna e
  // fa ridisegnare il componente.
  const [code, setCode] = useState('')
  // Il JSX restituito descrive cosa mostrare a schermo.
  return (
    // Al submit (Invio o clic sul bottone) chiama il gestore che il padre costruisce col codice
    // attuale; il padre si occupa anche di preventDefault per evitare il ricaricamento pagina.
    <form className="join" onSubmit={onSubmit(code)}>
      {/* Etichetta collegata al campo tramite htmlFor="code" = id dell'input (accessibilità) */}
      <label htmlFor="code">{t('joinCode')}</label>
      {/* Contenitore che mette campo e bottone sulla stessa riga */}
      <div className="inline">
        {/* Campo del codice stanza */}
        <input
          // id usato dall'etichetta sopra
          id="code"
          // input controllato: mostra sempre il valore dello stato React
          value={code}
          // il codice della stanza è lungo al massimo 5 caratteri
          maxLength={5}
          // niente suggerimenti del browser: un codice di stanza non va ricordato
          autoComplete="off"
          // sulle tastiere dei telefoni propone direttamente le maiuscole
          autoCapitalize="characters"
          // niente sottolineature rosse del correttore ortografico
          spellCheck={false}
          // validazione nativa del browser: esattamente 5 lettere o cifre
          pattern="[A-Za-z0-9]{5}"
          // il campo non può essere inviato vuoto
          required
          // a ogni modifica: converte in maiuscolo, toglie tutto ciò che non è A-Z o 0-9
          // e salva il risultato nello stato (che poi torna nel campo tramite value)
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        {/* Bottone di invio (in un form il tipo predefinito è submit): disattivato se la
            lobby è bloccata o se il codice non è ancora completo */}
        <button disabled={disabled || code.length !== 5}>{t('join')}</button>
      </div>
    </form>
  )
}
