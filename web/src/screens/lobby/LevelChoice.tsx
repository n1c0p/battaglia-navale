// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n dà la funzione di traduzione t(); Key è il tipo delle chiavi di traduzione valide.
import { useI18n, type Key } from '../../i18n'

// I quattro livelli dell'IA; "as const" fissa i valori letterali 1..4 nel tipo TypeScript.
const LEVELS = [1, 2, 3, 4] as const

// Props passate dal padre (Lobby).
interface Props {
  // livello attualmente scelto
  level: number
  // callback chiamata quando l'utente sceglie un altro livello
  onChange: (level: number) => void
}

/**
 * Scelta del livello dell'IA (1 Facile … 4 Esperto).
 *
 * È un gruppo di radio button "controllati": quale è selezionato lo decide la prop `level`
 * del padre, e un clic non cambia nulla da solo ma chiama `onChange`, che aggiorna lo stato
 * nella Lobby; la Lobby poi ridisegna questo componente col nuovo valore.
 */
export function LevelChoice({ level, onChange }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  return (
    // fieldset raggruppa i radio: gli screen reader li annunciano come un unico gruppo.
    <fieldset className="choices levels">
      {/* Titolo del gruppo, nascosto alla vista (sr-only) ma letto dagli screen reader */}
      <legend className="sr-only">{t('vsAi')}</legend>
      {/* Un'etichetta con radio per ogni livello; key={lv} serve a React per riconoscere
          ogni elemento della lista tra un render e l'altro */}
      {LEVELS.map((lv) => (
        // la classe 'chosen' evidenzia graficamente il livello selezionato
        <label key={lv} className={level === lv ? 'chosen' : ''}>
          {/* Radio button del livello */}
          <input
            type="radio"
            // stesso name per tutti: il browser li tratta come un gruppo a scelta singola
            name="level"
            value={lv}
            // selezionato solo se corrisponde al livello nello stato del padre
            checked={level === lv}
            // alla scelta avvisa il padre col nuovo livello
            onChange={() => onChange(lv)}
          />
          {/* Nome del livello tradotto: chiavi level1..level4. Il cast "as Key" dice a
              TypeScript che la stringa costruita è davvero una chiave esistente */}
          {t(`level${lv}` as Key)}
        </label>
      ))}
    </fieldset>
  )
}
