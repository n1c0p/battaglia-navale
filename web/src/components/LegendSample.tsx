// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri

export interface LegendSampleProps {
  hull?: string
  mark?: string
  last?: boolean
}

/** Una casella dimostrativa con gli stessi segni della griglia. */
export function LegendSample({ hull, mark, last }: LegendSampleProps) {
  return (
    <span className={`cell sample ${last ? 'last' : ''}`} aria-hidden="true">
      {hull !== undefined && <span className={`hull h ${hull}`} />}
      {mark && <span className={`mark ${mark}`} />}
    </span>
  )
}
