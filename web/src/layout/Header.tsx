// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n legge dal contesto la funzione di traduzione t.
import { useI18n } from '../i18n'
// Selettore della lingua (legge e cambia la lingua tramite il contesto).
import { LanguageSelect } from './LanguageSelect'
// Pulsante per accendere/spegnere i suoni.
import { SoundToggle } from './SoundToggle'

/** Props del componente. */
interface Props {
  // true durante una partita (qualunque fase tranne la lobby).
  inGame: boolean
  // true se i suoni sono accesi.
  sound: boolean
  // Funzione che inverte lo stato dei suoni, gestito da App.
  onToggleSound: () => void
}

/**
 * Testata: titolo e strumenti (suoni, lingua).
 * Lo stato dei suoni vive in App e arriva qui via props; la lingua invece passa dal contesto,
 * quindi LanguageSelect non ha bisogno di props.
 */
export function Header({ inGame, sound, onToggleSound }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  return (
    <header className="masthead">
      <h1>
        {/* Il titolo è un link alla home. Durante una partita il clic viene annullato con
            preventDefault: ricaricare la pagina non farebbe perdere la partita (c'è il
            resume), ma sarebbe un'interruzione inutile. "inGame && ..." esegue
            preventDefault solo se inGame è true. */}
        <a href="/" onClick={(e) => inGame && e.preventDefault()}>
          {t('title')}
        </a>
      </h1>
      {/* Gruppo degli strumenti a destra del titolo. */}
      <div className="tools">
        {/* Interruttore dei suoni: riceve lo stato e la funzione per cambiarlo. */}
        <SoundToggle enabled={sound} onToggle={onToggleSound} />
        {/* Selettore della lingua. */}
        <LanguageSelect />
      </div>
    </header>
  )
}
