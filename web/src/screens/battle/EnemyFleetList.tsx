// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// shipName(t, i) dà il nome tradotto dell'i-esima nave della flotta; useI18n dà t().
import { shipName, useI18n } from '../../i18n'
// FLEET: le lunghezze delle navi [5, 4, 3, 3, 2]; sunkFlags: quali di queste sono affondate.
import { FLEET, sunkFlags } from '../../state/fleet'
// Nave affondata come la manda il server (lunghezza e celle).
import type { SunkShip } from '../../state/types'

/**
 * Flotta avversaria: le navi affondate sono barrate.
 * Elenca tutte le navi nemiche con il loro nome e una fila di quadratini lunga quanto la
 * nave; quelle già affondate ricevono la classe CSS 'sunk' (testo barrato).
 */
export function EnemyFleetList({ sunk }: { sunk: SunkShip[] }) {
  // Traduzioni.
  const { t } = useI18n()
  // Un booleano per ogni nave di FLEET, nello stesso ordine: true se affondata.
  // sunkFlags gestisce il caso delle due navi da 3 (la prima affondata segna la prima).
  const flags = sunkFlags(sunk)
  return (
    <ul className="enemy-fleet">
      {/* Rendering di una lista: map trasforma ogni lunghezza in un <li>. React chiede una
          "key" univoca per ogni elemento di una lista, per capire quale elemento è quale fra
          un aggiornamento e l'altro; qui l'indice va bene perché la flotta non cambia mai
          ordine né lunghezza. */}
      {FLEET.map((size, i) => (
        <li key={i} className={flags[i] ? 'sunk' : ''}>
          {/* Nome della nave (es. "Portaerei") */}
          <span className="ship-name">{shipName(t, i)}</span>
          {/* Quadratini decorativi, uno per cella: nascosti agli screen reader
              (aria-hidden) perché leggerebbero "quadrato nero" più volte */}
          <span className="pips" aria-hidden="true">
            {/* repeat ripete il carattere tante volte quante sono le celle */}
            {'■'.repeat(size)}
          </span>
          {/* Il barrato è solo visivo: chi usa uno screen reader non lo vedrebbe. Per questo,
              se la nave è affondata, aggiungiamo ": affondata" in un testo visibile solo agli
              screen reader (classe sr-only, nascosto a schermo ma letto ad alta voce) */}
          {flags[i] && <span className="sr-only">: {t('sunk')}</span>}
        </li>
      ))}
    </ul>
  )
}
