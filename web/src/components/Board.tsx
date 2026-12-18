// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useState: "hook" di React che dà al componente una variabile che sopravvive fra un
// disegno e l'altro e, quando cambia, fa ridisegnare il componente.
// KeyboardEvent: il tipo dell'evento tastiera di React (serve solo a TypeScript).
import { useState, type KeyboardEvent } from 'react'
// label(r, c) -> "A1"; ROWS = 'ABCDEFGHIJ' (lettere delle righe); SIZE = 10 (lato griglia).
import { label, ROWS, SIZE } from '../state/fleet'
// Esito di un colpo: 'miss' | 'hit' | 'sunk'.
import type { ShotOutcome } from '../state/types'

/**
 * Cosa disegnare in una casella. Board non conosce le regole del gioco: è il genitore
 * (EnemyBoard, OwnBoard, la schermata di piazzamento) a restituire un CellView per ogni
 * casella tramite la prop `view`.
 */
export interface CellView {
  hull?: string // classi dello scafo: "hull h start" ecc.
  mark?: ShotOutcome | 'known' // known = acqua certa (attorno a nave affondata, navi non a contatto)
  last?: boolean // ultimo colpo su questa griglia
  // Anteprima durante il piazzamento: la nave ci sta ('ok', verde) o no ('bad', rosso).
  preview?: 'ok' | 'bad'
  // Descrizione della casella per gli screen reader (senza coordinate, le aggiunge Board).
  aria: string
}

// Props della griglia.
interface Props {
  // Nome accessibile della griglia (aria-label).
  title: string
  // Funzione chiamata per ogni casella: dice cosa disegnarci.
  view: (r: number, c: number) => CellView
  // Clic su una casella; se assente la griglia è solo da guardare.
  onCell?: (r: number, c: number) => void
  // Casella sotto il mouse o col focus (null quando il mouse esce): serve all'anteprima
  // del piazzamento.
  onHover?: (cell: [number, number] | null) => void
  // Se una casella è cliccabile in questo momento; se assente, lo sono tutte.
  canClick?: (r: number, c: number) => boolean
  // Classi CSS aggiuntive (es. 'armed'); di default stringa vuota.
  className?: string
}

/**
 * Griglia 10x10 con intestazioni di colonna (1-10) e di riga (A-J).
 * Se riceve onCell è interattiva: ogni casella è un <button>, raggiungibile con Tab e
 * navigabile con le frecce. Altrimenti le caselle sono semplici <div>.
 * Gli scafi sono disegnati cella per cella con classi CSS (h/v, start/end), così una nave
 * appare come un unico tratto di penna continuo.
 */
export function Board({ title, view, onCell, onHover, canClick, className = '' }: Props) {
  // Casella che "possiede" il focus da tastiera, come [riga, colonna]; si parte da A1.
  // Serve al "roving tabindex": una sola casella della griglia è raggiungibile con Tab
  // (tabIndex 0), tutte le altre no (-1); dentro la griglia ci si muove con le frecce.
  // Così Tab entra ed esce dalla griglia con un solo tasto invece di cento.
  const [focus, setFocus] = useState<[number, number]>([0, 0])
  // La griglia è interattiva se il genitore ha passato onCell (Boolean converte in true/false).
  const interactive = Boolean(onCell)

  /** Navigazione con le frecce: sposta il focus sulla casella adiacente. */
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // Per ogni freccia, lo spostamento [righe, colonne].
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }
    // Spostamento del tasto premuto (undefined se non è una freccia).
    const d = moves[e.key]
    // Altri tasti (Invio, Spazio, Tab...) proseguono col comportamento normale.
    if (!d) return
    // Impediamo alla freccia di far scorrere la pagina.
    e.preventDefault()
    // Nuova riga, bloccata fra 0 e SIZE - 1 per non uscire dalla griglia.
    const r = Math.min(SIZE - 1, Math.max(0, focus[0] + d[0]))
    // Nuova colonna, stesso limite.
    const c = Math.min(SIZE - 1, Math.max(0, focus[1] + d[1]))
    // e.currentTarget è il <div> della griglia (dove è montato l'ascoltatore). Cerchiamo al
    // suo interno il pulsante con data-cell="r-c" e gli diamo il focus nativo del DOM.
    // Non aggiorniamo focus qui: lo farà l'onFocus di quella casella. ?. evita errori se
    // l'elemento non esiste.
    e.currentTarget.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus()
  }

  return (
    <div
      // Classe 'interactive' solo per le griglie cliccabili, più le classi extra del genitore.
      className={`board ${interactive ? 'interactive' : ''} ${className}`}
      // role="grid": dice alle tecnologie assistive che questa è una tabella navigabile
      // fatta di righe (role="row") e celle (role="gridcell").
      role="grid"
      // Il nome della griglia letto dallo screen reader.
      aria-label={title}
      // Gli eventi tastiera delle caselle "risalgono" (bubbling) fino a qui: un solo
      // ascoltatore per tutta la griglia invece di uno per casella. Solo se interattiva.
      onKeyDown={interactive ? onKeyDown : undefined}
      // Quando il mouse esce dalla griglia avvisiamo il genitore (niente più anteprima).
      // ?.() chiama onHover solo se è stata passata.
      onMouseLeave={() => onHover?.(null)}
    >
      {/* Angolo vuoto in alto a sinistra, sopra le lettere delle righe. aria-hidden: è solo
          decorazione, gli screen reader lo ignorano */}
      <div className="corner" aria-hidden="true" />
      {/* Intestazione delle colonne 1..10. Array.from({ length: SIZE }, fn) crea un array di
          10 elementi chiamando fn con l'indice (il primo argomento, _, non ci serve).
          La key con prefisso "h" la distingue dalle key delle righe, che stanno nello
          stesso elenco di figli. Nascosti agli screen reader: le coordinate sono già
          nell'aria-label di ogni casella */}
      {Array.from({ length: SIZE }, (_, c) => (
        <div key={`h${c}`} className="coord" aria-hidden="true">
          {/* Numeri da 1 a 10 (l'indice parte da 0) */}
          {c + 1}
        </div>
      ))}
      {/* Le 10 righe della griglia */}
      {Array.from({ length: SIZE }, (_, r) => (
        <div
          key={`r${r}`}
          role="row"
          // Classi 'first' e 'last' sulla prima e ultima riga, per i bordi arrotondati nel CSS.
          className={`row${r === 0 ? ' first' : ''}${r === SIZE - 1 ? ' last' : ''}`}
        >
          {/* Lettera della riga (A..J), decorativa come i numeri */}
          <div className="coord" aria-hidden="true">
            {ROWS[r]}
          </div>
          {/* Le 10 caselle della riga */}
          {Array.from({ length: SIZE }, (_, c) => {
            // Chiediamo al genitore cosa disegnare in questa casella.
            const v = view(r, c)
            // Classi della casella: 'cell' sempre, poi l'anteprima e 'last' se presenti.
            // I valori assenti diventano false/undefined e filter(Boolean) li scarta;
            // join(' ') unisce il resto in una stringa, es. "cell preview-ok last".
            const cls = ['cell', v.preview && `preview-${v.preview}`, v.last && 'last']
              .filter(Boolean)
              .join(' ')
            // Contenuto interno, uguale per le due versioni (div o button). <></> è un
            // "Fragment": raggruppa più elementi senza aggiungere un tag al DOM.
            const content = (
              <>
                {/* Il pezzo di scafo, se in questa casella c'è una nave */}
                {v.hull && <span className={v.hull} />}
                {/* Il segno del colpo, sopra lo scafo: classe 'mark' più il tipo */}
                {v.mark && <span className={`mark ${v.mark}`} />}
              </>
            )
            // Testo per screen reader con le coordinate davanti, es. "B7: colpito".
            const aria = `${label(r, c)}: ${v.aria}`
            // Griglia di sola lettura: una semplice cella non focalizzabile.
            if (!interactive) {
              return (
                // key={c}: le caselle sono un elenco, React vuole una key univoca fra fratelli.
                <div key={c} role="gridcell" className={cls} aria-label={aria}>
                  {content}
                </div>
              )
            }
            // Griglia interattiva: la casella si può cliccare adesso?
            const enabled = canClick ? canClick(r, c) : true
            // È questa la casella che possiede il focus da tastiera?
            const focused = focus[0] === r && focus[1] === c
            return (
              <button
                key={c}
                // type="button": non invia form per sbaglio (il default di <button> è submit).
                type="button"
                // Per le tecnologie assistive è una cella della griglia, anche se è un pulsante.
                role="gridcell"
                className={cls}
                // Attributo personalizzato che onKeyDown usa per trovare la casella "r-c".
                data-cell={`${r}-${c}`}
                aria-label={aria}
                // aria-disabled invece di disabled: un pulsante disabled non può ricevere il
                // focus, e la navigazione con le frecce si interromperebbe sulle caselle già
                // colpite. Così restano raggiungibili e lette come "non disponibili";
                // il CSS usa questo attributo per lo stile (es. .armed).
                aria-disabled={!enabled}
                // Roving tabindex: solo la casella col focus è nella sequenza del Tab.
                tabIndex={focused ? 0 : -1}
                // Al clic chiamiamo onCell solo se la casella è abilitata (&& come "if").
                onClick={() => enabled && onCell?.(r, c)}
                // Il mouse entra nella casella: aggiorniamo l'anteprima del genitore.
                onMouseEnter={() => onHover?.([r, c])}
                // La casella riceve il focus (da frecce, Tab o clic):
                onFocus={() => {
                  // ricordiamo che ora è lei la casella attiva (aggiorna i tabIndex),
                  setFocus([r, c])
                  // e mostriamo l'anteprima anche a chi usa la tastiera.
                  onHover?.([r, c])
                }}
              >
                {content}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
