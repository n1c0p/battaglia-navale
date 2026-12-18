// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n legge dal contesto la funzione di traduzione t.
import { useI18n } from '../i18n'

/** Props del componente. */
interface Props {
  // true se i suoni sono accesi.
  enabled: boolean
  // Funzione chiamata al clic per accenderli o spegnerli.
  onToggle: () => void
}

/**
 * Interruttore dei suoni, spenti di default.
 * Il componente non ha stato proprio: mostra ciò che riceve e avvisa il genitore al clic.
 */
export function SoundToggle({ enabled, onToggle }: Props) {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  // type="button" evita che il pulsante invii un form; aria-pressed lo presenta ai lettori di
  // schermo come pulsante "premuto/non premuto" in base a enabled.
  return (
    <button type="button" className="sound-toggle" aria-pressed={enabled} onClick={onToggle}>
      {/* Simbolo decorativo (nascosto ai lettori di schermo): nota musicale se acceso,
          croce se spento. */}
      <span aria-hidden="true">{enabled ? '♪ ' : '× '}</span>
      {/* Parola "Suoni" tradotta. */}
      {t('sound')}
    </button>
  )
}
