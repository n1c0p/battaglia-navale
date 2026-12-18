// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../i18n'

/** Abbandona la partita, dopo una conferma (conta come sconfitta). */
export function LeaveButton({ onLeave }: { onLeave: () => void }) {
  const { t } = useI18n()
  return (
    <button className="leave" onClick={() => window.confirm(t('leaveConfirm')) && onLeave()}>
      {t('leave')}
    </button>
  )
}
