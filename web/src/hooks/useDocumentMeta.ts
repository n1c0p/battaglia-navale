// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useEffect } from 'react'
import type { Lang } from '../i18n'

/** Tiene allineati lingua del documento e titolo della scheda. */
export function useDocumentMeta(lang: Lang, title: string) {
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = title
  }, [lang, title])
}
