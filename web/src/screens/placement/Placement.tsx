// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useState: stato locale; useEffect: codice da eseguire dopo il render (qui per registrare
// e togliere l'ascolto della tastiera).
import { useEffect, useState } from 'react'
// Board: griglia 10x10 riutilizzabile; LeaveButton: bottone per abbandonare la partita.
import { Board } from '../../components/Board'
import { LeaveButton } from '../../components/LeaveButton'
// useI18n restituisce t(), la funzione che traduce i testi.
import { useI18n } from '../../i18n'
// Funzioni sulla flotta: canPlace controlla se una nave sta lì rispettando le regole,
// FLEET sono le lunghezze [5, 4, 3, 3, 2], hulls disegna gli scafi, key fa "riga,colonna",
// randomFleet genera una flotta valida a caso, shipCells elenca le caselle di una nave.
import { canPlace, FLEET, hulls, key, randomFleet, shipCells } from '../../state/fleet'
// Tipo di una nave posata: size, r, c, horizontal.
import type { ShipPos } from '../../state/types'
// Sottocomponenti di questa schermata.
import { PlacedFleet } from './PlacedFleet'
import { ShipPicker } from './ShipPicker'

// Props passate da App.
interface Props {
  // true quando la flotta è già stata inviata e accettata dal server
  placed: boolean
  // la flotta confermata (dal server), mostrata quando placed è true
  myShips: ShipPos[]
  waitingFor: string | null // nick dell'avversario se si attende la sua disposizione
  adjacent: boolean // regola della stanza
  // invia la flotta completa al server ("Pronto")
  onReady: (ships: ShipPos[]) => void
  // abbandona la partita
  onLeave: () => void
}

/**
 * Piazzamento della flotta: clic, tasto R per ruotare, anteprima, disponi a caso.
 *
 * Si dispongono le 5 navi (5, 4, 3, 3, 2) sulla griglia 10x10:
 * - un clic posa la nave selezionata partendo dalla casella cliccata (verso destra o in giù);
 * - il tasto R o il bottone "Ruota" cambia orientamento (orizzontale/verticale);
 * - sotto il cursore compare un'anteprima, blu se la posizione è valida, rossa se no;
 * - un clic su una nave già posata (sulla griglia o nell'elenco) la riprende in mano;
 * - "Disponi a caso" usa randomFleet, "Azzera" svuota la griglia, "Pronto" invia.
 * Il server valida comunque la disposizione. Dopo la conferma (`placed`) si mostra
 * PlacedFleet, che attende l'avversario.
 */
export function Placement({
  placed,
  myShips,
  waitingFor,
  adjacent,
  onReady,
  onLeave,
}: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // Una voce per nave della flotta: la posizione se posata, null se ancora da posare.
  // useState con una funzione la esegue solo al primo render (inizializzazione "pigra").
  const [ships, setShips] = useState<(ShipPos | null)[]>(() => FLEET.map(() => null))
  // Indice della nave selezionata nell'elenco (si parte dalla prima, la più lunga).
  const [sel, setSel] = useState(0)
  // Orientamento della nave in mano: true = orizzontale.
  const [horizontal, setHorizontal] = useState(true)
  // Casella sotto il cursore [riga, colonna], null se il mouse è fuori dalla griglia.
  const [hover, setHover] = useState<[number, number] | null>(null)

  // Le navi posate tranne quella di indice `except`: servono a canPlace per controllare
  // sovrapposizioni e contatti. Il predicato "s is ShipPos" dice a TypeScript che dopo il
  // filtro non restano null.
  const others = (except: number) => ships.filter((s, i): s is ShipPos => !!s && i !== except)
  // La flotta è completa quando nessuna voce è null (Boolean(null) è false).
  const complete = ships.every(Boolean)

  // Effetto: ascolta la tastiera per il tasto R. Va dichiarato prima di qualunque return
  // anticipato, perché React richiede che gli hook siano chiamati sempre nello stesso ordine.
  useEffect(() => {
    // A flotta confermata non c'è più nulla da ruotare: nessun ascoltatore.
    if (placed) return
    // Gestore dei tasti premuti in tutta la pagina.
    const onKey = (e: KeyboardEvent) => {
      // R o r inverte l'orientamento, ma non se si sta scrivendo in un campo di testo.
      if ((e.key === 'r' || e.key === 'R') && !(e.target instanceof HTMLInputElement)) {
        // forma a funzione: parte dal valore più recente dello stato e lo inverte
        setHorizontal((h) => !h)
      }
    }
    // Registra il gestore sulla finestra.
    window.addEventListener('keydown', onKey)
    // Funzione di "cleanup": React la chiama quando il componente sparisce o prima di
    // rieseguire l'effetto, così l'ascoltatore non resta attivo né viene duplicato.
    return () => window.removeEventListener('keydown', onKey)
    // Array delle dipendenze: l'effetto si riesegue solo quando cambia `placed`.
  }, [placed])

  // Rendering condizionale: flotta già confermata, si mostra solo l'attesa dell'avversario.
  if (placed) {
    return <PlacedFleet ships={myShips} waitingFor={waitingFor} onLeave={onLeave} />
  }

  // Nave "in mano": quella selezionata se non è ancora posata, altrimenti -1 (nessuna).
  const current = ships[sel] === null ? sel : -1
  // Anteprima: la nave in mano messa nella casella sotto il cursore, se ci sono entrambe.
  const preview: ShipPos | null =
    hover && current >= 0 ? { size: FLEET[current], r: hover[0], c: hover[1], horizontal } : null
  // L'anteprima è valida? Decide il colore (blu se sì, rosso se no).
  const previewOk = preview ? canPlace(preview, others(current), adjacent) : false
  // Insieme delle chiavi "r,c" coperte dall'anteprima, per un controllo veloce casella per
  // casella; un Set vuoto se non c'è anteprima.
  const previewCells = new Set(preview ? shipCells(preview).map(([r, c]) => key(r, c)) : [])
  // Mappa delle caselle occupate dalle navi già posate (i null vengono scartati).
  const map = hulls(ships.filter((s): s is ShipPos => !!s))
  // Indice della nave posata che occupa la casella (r, c), oppure -1 se è acqua.
  const owner = (r: number, c: number) =>
    ships.findIndex((s) => s && shipCells(s).some(([sr, sc]) => sr === r && sc === c))

  // Prima nave ancora da posare partendo da `from` e proseguendo in modo circolare (il %
  // riporta all'inizio dopo l'ultima). Se sono tutte posate restituisce `from`.
  function nextFree(list: (ShipPos | null)[], from: number) {
    for (let k = 0; k < FLEET.length; k++) {
      // indice candidato, che "gira" in fondo all'elenco
      const i = (from + k) % FLEET.length
      // primo posto libero trovato
      if (!list[i]) return i
    }
    // nessun posto libero: resta dov'era
    return from
  }

  // Clic su una nave dell'elenco: se era posata torna in mano
  function pick(i: number) {
    // La nave era già sulla griglia?
    if (ships[i]) {
      // Copia dell'array: lo stato React non va modificato direttamente, ma sostituito
      // con un nuovo valore perché React si accorga del cambiamento.
      const next = ships.slice()
      // toglie la nave dalla griglia
      next[i] = null
      // salva la nuova flotta
      setShips(next)
    }
    // In ogni caso la nave cliccata diventa quella selezionata.
    setSel(i)
  }

  // Clic su una casella della griglia.
  function onCell(r: number, c: number) {
    // calcolata dal click e non dall'hover: su touch l'hover non esiste
    const candidate = current >= 0 ? { size: FLEET[current], r, c, horizontal } : null
    // La nave in mano può stare lì secondo le regole della stanza?
    const ok = candidate !== null && canPlace(candidate, others(current), adjacent)
    // Quale nave posata occupa la casella cliccata (-1 se nessuna)?
    const i = owner(r, c)
    // Clic su una nave posata dove non si può posare quella in mano:
    if (i >= 0 && !ok) {
      // riprendi in mano la nave già posata
      const next = ships.slice()
      // conserva il suo orientamento, così la si può riposare com'era
      setHorizontal(ships[i]!.horizontal)
      // la toglie dalla griglia
      next[i] = null
      // salva la flotta aggiornata
      setShips(next)
      // e la seleziona come nave in mano
      setSel(i)
      return
    }
    // Posizione valida: posa la nave in mano.
    if (candidate && ok) {
      // nuova copia dell'array con la nave messa al suo posto
      const next = ships.slice()
      next[current] = candidate
      setShips(next)
      // seleziona automaticamente la prossima nave ancora da posare
      setSel(nextFree(next, current))
    }
  }

  return (
    <section className="placement">
      {/* Titolo e istruzioni */}
      <h2>{t('placeTitle')}</h2>
      <p className="hint">{t('placeHint')}</p>
      {/* Promemoria della regola della stanza (navi che si toccano o no) */}
      <p className="rule-line">{t(adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}</p>
      {/* Griglia a sinistra, comandi a destra (o sotto su schermi stretti) */}
      <div className="placement-layout">
        {/* Griglia cliccabile: onCell riceve i clic, onHover la casella sotto il cursore
            (setHover viene passato direttamente come callback) */}
        <Board
          title={t('yourFleet')}
          onCell={onCell}
          onHover={setHover}
          // view dice per ogni casella cosa disegnare
          view={(r, c) => {
            // chiave "r,c" della casella
            const k = key(r, c)
            return {
              // scafo della nave posata, se c'è
              hull: map[k],
              // casella coperta dall'anteprima: 'ok' (blu) o 'bad' (rossa); altrimenti nulla
              preview: previewCells.has(k) ? (previewOk ? 'ok' : 'bad') : undefined,
              // descrizione testuale per gli screen reader
              aria: map[k] ? t('cellShip') : t('cellWater'),
            }
          }}
        />
        {/* Pannello dei comandi */}
        <div className="dock">
          {/* Elenco delle navi: clic per selezionarne una o riprenderla in mano */}
          <ShipPicker ships={ships} current={current} onPick={pick} />
          {/* Orientamento attuale; aria-live="polite" fa annunciare agli screen reader il
              cambio (es. dopo il tasto R) appena hanno finito di parlare */}
          <p className="orientation" aria-live="polite">
            {horizontal ? t('horizontal') : t('vertical')}
          </p>
          <div className="actions">
            {/* Ruota: stesso effetto del tasto R */}
            <button onClick={() => setHorizontal((h) => !h)}>{t('rotate')}</button>
            {/* Disponi a caso: flotta casuale valida per la regola, poi seleziona la prima */}
            <button
              onClick={() => {
                setShips(randomFleet(adjacent))
                setSel(0)
              }}
            >
              {t('randomize')}
            </button>
            {/* Azzera: svuota la griglia e riparte dalla prima nave */}
            <button
              onClick={() => {
                setShips(FLEET.map(() => null))
                setSel(0)
              }}
            >
              {t('reset')}
            </button>
            {/* Pronto: attivo solo a flotta completa; invia le navi al padre (e quindi al
                server, che le valida). Il cast è sicuro perché complete garantisce che non
                ci siano null */}
            <button
              className="primary"
              disabled={!complete}
              onClick={() => onReady(ships as ShipPos[])}
            >
              {t('ready')}
            </button>
          </div>
        </div>
      </div>
      {/* Bottone per abbandonare la partita */}
      <LeaveButton onLeave={onLeave} />
    </section>
  )
}
