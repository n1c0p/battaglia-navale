// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useRef: hook di React che crea una "scatola" persistente; collegata a un elemento con
// ref={...}, ci permette di raggiungere l'elemento DOM vero e chiamarne i metodi.
import { useRef } from 'react'
// t() per tradurre; Key = tipo delle chiavi di traduzione.
import { useI18n, type Key } from '../i18n'
// La casella dimostrativa e il tipo delle sue props.
import { LegendSample, type LegendSampleProps } from './LegendSample'

// Righe fisse della legenda: per ognuna, come disegnare la casella di esempio e la chiave
// del testo che la spiega. Definite fuori dal componente perché non cambiano mai.
const ROWS: { sample: LegendSampleProps; text: Key }[] = [
  // Colpo in acqua: un punto.
  { sample: { mark: 'miss' }, text: 'legendMiss' },
  // Colpito: croce rossa su casella rosata.
  { sample: { mark: 'hit' }, text: 'legendHit' },
  // Nave affondata: sagoma pallida con il segno di affondato.
  { sample: { hull: 'sunk', mark: 'sunk' }, text: 'legendSunk' },
  // La tua nave (hull '' = scafo normale).
  { sample: { hull: '' }, text: 'legendShip' },
  // La tua nave colpita.
  { sample: { hull: '', mark: 'hit' }, text: 'legendShipHit' },
  // Nave nemica rivelata a fine partita: tratteggiata.
  { sample: { hull: 'ghost' }, text: 'legendGhost' },
  // Ultimo colpo: casella cerchiata.
  { sample: { last: true }, text: 'legendLast' },
]

/**
 * Pulsante + finestra (dialog nativo) che spiega segni e regole della partita.
 * Si usa l'elemento HTML <dialog>: con showModal() il browser lo apre sopra la pagina,
 * blocca il resto, gestisce il tasto Esc e il focus, senza librerie esterne.
 */
export function Legend({ adjacent }: { adjacent: boolean }) {
  // Traduzioni.
  const { t } = useI18n()
  // Riferimento all'elemento <dialog>: null finché React non lo mette nella pagina.
  const dialog = useRef<HTMLDialogElement>(null)
  // Se le navi non possono toccarsi, aggiungiamo in fondo la riga dell'"acqua certa"
  // (cerchietto vuoto), che esiste solo con quella regola. [...ROWS, x] crea un nuovo
  // array senza modificare ROWS. "as Key" serve a TypeScript per capire il tipo del letterale.
  const rows = adjacent ? ROWS : [...ROWS, { sample: { mark: 'known' }, text: 'legendKnown' as Key }]

  return (
    // Fragment (<>...</>): restituiamo due elementi fratelli senza un contenitore in più.
    <>
      {/* Pulsante con l'aspetto di un link; al clic apre la finestra in modalità modale.
          dialog.current è l'elemento DOM vero; ?. evita errori se non è ancora montato */}
      <button type="button" className="link-button" onClick={() => dialog.current?.showModal()}>
        {t('legendOpen')}
      </button>
      <dialog
        // Collega l'elemento al riferimento: da ora dialog.current punta a questo <dialog>.
        ref={dialog}
        className="legend"
        // Il nome accessibile della finestra è il testo del titolo con id "legend-title".
        aria-labelledby="legend-title"
        // Chiusura cliccando fuori: un clic sullo sfondo scuro (backdrop) arriva al <dialog>
        // stesso come target, mentre un clic sul contenuto ha come target un elemento
        // interno. Quindi chiudiamo solo se il target è proprio il dialog.
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        {/* Titolo della finestra, referenziato da aria-labelledby */}
        <h2 id="legend-title">{t('legendTitle')}</h2>
        <ul>
          {/* Una voce per ogni riga; la chiave del testo è unica e fa da key per React */}
          {rows.map((row) => (
            <li key={row.text}>
              {/* Lo "spread" {...row.sample} passa ogni campo dell'oggetto come prop
                  separata: equivale a hull={...} mark={...} last={...} */}
              <LegendSample {...row.sample} />
              {/* La spiegazione tradotta */}
              <span>{t(row.text)}</span>
            </li>
          ))}
        </ul>
        {/* Sezione regole */}
        <h3>{t('legendRules')}</h3>
        {/* Come funzionano i turni */}
        <p>{t('legendTurns')}</p>
        {/* La regola di questa stanza: navi a contatto ammesse o no */}
        <p>{t(adjacent ? 'legendTouchYes' : 'legendTouchNo')}</p>
        {/* Un form con method="dialog" dentro un <dialog>: inviarlo chiude la finestra,
            senza JavaScript. Il pulsante (submit di default) fa proprio questo */}
        <form method="dialog">
          {/* autoFocus: all'apertura il focus va su "Chiudi", così chi usa la tastiera può
              chiudere subito con Invio */}
          <button className="primary" autoFocus>
            {t('close')}
          </button>
        </form>
      </dialog>
    </>
  )
}
