// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n } from '../../i18n'

interface Props {
  adjacent: boolean
  onChange: (adjacent: boolean) => void
}

/** Scelta della regola: le navi possono toccarsi? */
export function RuleChoice({ adjacent, onChange }: Props) {
  const { t } = useI18n()
  return (
    <>
      <fieldset className="choices rule-choice">
        <legend>{t('ruleQuestion')}</legend>
        {[true, false].map((v) => (
          <label key={String(v)} className={adjacent === v ? 'chosen' : ''}>
            <input
              type="radio"
              name="adjacent"
              checked={adjacent === v}
              onChange={() => onChange(v)}
            />
            {t(v ? 'ruleTouchYes' : 'ruleTouchNo')}
          </label>
        ))}
      </fieldset>
      <p className="hint rule-hint">{t(adjacent ? 'ruleTouchYesHint' : 'ruleTouchNoHint')}</p>
    </>
  )
}
