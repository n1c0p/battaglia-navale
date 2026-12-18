// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useI18n legge dal contesto la funzione di traduzione t.
import { useI18n } from '../i18n'

// Indirizzo del repository: la licenza GPLv3 richiede che il sorgente sia raggiungibile.
const SOURCE_URL = 'https://github.com/n1c0p/battaglia-navale'

/** Piede di pagina con il link al codice sorgente (GPLv3). Non riceve props. */
export function Footer() {
  // Funzione di traduzione per la lingua corrente.
  const { t } = useI18n()
  return (
    <footer>
      {/* Link al sorgente con il testo tradotto. */}
      <a href={SOURCE_URL}>{t('source')}</a>
    </footer>
  )
}
