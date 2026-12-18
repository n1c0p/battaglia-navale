// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useI18n, type Key } from '../../i18n'

const LEVELS = [1, 2, 3, 4] as const

interface Props {
  level: number
  onChange: (level: number) => void
}

/** Scelta del livello dell'IA (1 Facile … 4 Esperto). */
export function LevelChoice({ level, onChange }: Props) {
  const { t } = useI18n()
  return (
    <fieldset className="choices levels">
      <legend className="sr-only">{t('vsAi')}</legend>
      {LEVELS.map((lv) => (
        <label key={lv} className={level === lv ? 'chosen' : ''}>
          <input
            type="radio"
            name="level"
            value={lv}
            checked={level === lv}
            onChange={() => onChange(lv)}
          />
          {t(`level${lv}` as Key)}
        </label>
      ))}
    </fieldset>
  )
}
