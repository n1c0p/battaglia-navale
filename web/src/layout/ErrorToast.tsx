// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'
import { errKey } from '../i18n/errors'

interface Props {
  code: string
  onClose: () => void
}

/** Messaggio d'errore temporaneo in basso. */
export function ErrorToast({ code, onClose }: Props) {
  const { t } = useI18n()
  return (
    <div className="toast" role="alert">
      <p>{t(errKey(code))}</p>
      <button onClick={onClose}>{t('close')}</button>
    </div>
  )
}
