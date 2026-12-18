// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Board: griglia 10x10 riutilizzabile; LeaveButton: bottone per abbandonare la partita.
import { Board } from '../../components/Board'
import { LeaveButton } from '../../components/LeaveButton'
// useI18n restituisce t(), la funzione che traduce i testi.
import { useI18n } from '../../i18n'
// hulls: mappa "casella -> classi CSS dello scafo"; key: chiave testuale "riga,colonna".
import { hulls, key } from '../../state/fleet'
// Tipo di una nave posata: dimensione, riga, colonna, orientamento.
import type { ShipPos } from '../../state/types'

// Props passate da Placement.
interface Props {
  // la flotta confermata, come registrata dal server
  ships: ShipPos[]
  // nome dell'avversario che sta ancora disponendo, null se non è noto
  waitingFor: string | null
  // abbandona la partita
  onLeave: () => void
}

/**
 * Flotta confermata: si aspetta che l'avversario finisca di disporre la sua.
 *
 * Mostra la propria griglia in sola lettura (nessun onCell: le caselle non sono cliccabili)
 * e un messaggio di attesa annunciato agli screen reader.
 */
export function PlacedFleet({ ships, waitingFor, onLeave }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // Calcola una volta per render quali caselle sono occupate e con quale pezzo di scafo.
  const map = hulls(ships)
  return (
    <section className="placement">
      {/* Stesso titolo della schermata di piazzamento */}
      <h2>{t('placeTitle')}</h2>
      {/* role="status": regione live, il messaggio viene letto dagli screen reader.
          Se il nome dell'avversario manca (??) si usa la parola generica "avversario" */}
      <p role="status">{t('waitingPlacement', { nick: waitingFor ?? t('opponent') })}</p>
      {/* Griglia: view è chiamata per ogni casella (r, c) e dice come disegnarla */}
      <Board
        title={t('yourFleet')}
        view={(r, c) => ({
          // classi dello scafo se nella casella c'è una nave, undefined se è acqua
          hull: map[key(r, c)],
          // descrizione testuale della casella per gli screen reader
          aria: map[key(r, c)] ? t('cellShip') : t('cellWater'),
        })}
      />
      {/* Bottone per abbandonare la partita */}
      <LeaveButton onLeave={onLeave} />
    </section>
  )
}
