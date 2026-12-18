// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'

const SOURCE_URL = 'https://github.com/n1c0p/battaglia-navale'

/** Piede di pagina con il link al codice sorgente (GPLv3). */
export function Footer() {
  const { t } = useI18n()
  return (
    <footer>
      <a href={SOURCE_URL}>{t('source')}</a>
    </footer>
  )
}
