// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// shipName: nome tradotto della nave in base al suo indice; useI18n: dà la funzione t().
import { shipName, useI18n } from '../../i18n'
// FLEET: lunghezze delle navi della flotta, [5, 4, 3, 3, 2].
import { FLEET } from '../../state/fleet'
// Tipo di una nave posata sulla griglia.
import type { ShipPos } from '../../state/types'

// Props passate da Placement.
interface Props {
  // una voce per nave della flotta: la posizione se è posata, null se è ancora da posare
  ships: (ShipPos | null)[]
  current: number // indice della nave in mano, -1 se sono tutte posate
  // chiamata col numero della nave cliccata: Placement la seleziona (e se era posata la
  // riprende in mano)
  onPick: (index: number) => void
}

/**
 * Elenco delle navi della flotta: quella in mano, quelle già posate.
 *
 * Ogni nave è un bottone "interruttore": aria-pressed dice agli screen reader quale è
 * quella selezionata; le classi CSS `current` e `done` la evidenziano a schermo.
 */
export function ShipPicker({ ships, current, onPick }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  return (
    // Lista ordinata: l'ordine delle navi è quello fisso della flotta.
    <ol className="fleet-list">
      {/* Un elemento per nave. Qui la key è l'indice: va bene perché la flotta non cambia
          mai ordine né lunghezza */}
      {FLEET.map((size, i) => (
        <li key={i}>
          {/* type="button" evita che il bottone faccia da submit se finisse in un form */}
          <button
            type="button"
            // classi: 'current' se è la nave in mano, 'done' se è già posata sulla griglia
            className={`ship-pick ${i === current ? 'current' : ''} ${ships[i] ? 'done' : ''}`}
            // stato premuto/non premuto annunciato dagli screen reader
            aria-pressed={i === current}
            // avvisa Placement che si vuole questa nave
            onClick={() => onPick(i)}
          >
            {/* Nome della nave (es. Portaerei) */}
            <span className="ship-name">{shipName(t, i)}</span>
            {/* Disegno della lunghezza con un quadratino per casella; aria-hidden lo
                nasconde agli screen reader, che altrimenti leggerebbero dei simboli */}
            <span className="pips" aria-hidden="true">
              {'■'.repeat(size)}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}
