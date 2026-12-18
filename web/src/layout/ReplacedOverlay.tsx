// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'

/** La partita è stata ripresa in un'altra scheda: questa si ferma. */
export function ReplacedOverlay() {
  const { t } = useI18n()
  return (
    <div className="overlay" role="alertdialog" aria-labelledby="replaced-msg">
      <p id="replaced-msg">{t('replaced')}</p>
      <button className="primary" autoFocus onClick={() => location.reload()}>
        {t('useThisTab')}
      </button>
    </div>
  )
}
