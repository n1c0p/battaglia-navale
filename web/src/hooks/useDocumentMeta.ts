// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useEffect esegue codice "a margine" del rendering (effetti collaterali sul mondo esterno).
import { useEffect } from 'react'
// Tipo delle lingue supportate ('it' | 'en'); "import type" sparisce dal JavaScript finale.
import type { Lang } from '../i18n'

/**
 * Hook personalizzato: tiene allineati lingua del documento e titolo della scheda.
 *
 * React gestisce solo ciò che sta dentro <div id="root">: l'attributo `lang` di <html> e il
 * `<title>` della pagina stanno fuori, quindi vanno aggiornati a mano con un effetto.
 *
 * @param lang  lingua corrente dell'interfaccia, scritta in `<html lang="...">` (utile a lettori
 *              di schermo, sillabazione e traduttori automatici del browser)
 * @param title testo da mostrare come titolo della scheda del browser, già tradotto
 */
export function useDocumentMeta(lang: Lang, title: string) {
  // L'effetto gira dopo che React ha aggiornato la pagina.
  useEffect(() => {
    // Imposta l'attributo lang dell'elemento <html>.
    document.documentElement.lang = lang
    // Imposta il titolo della scheda.
    document.title = title
    // Array delle dipendenze: l'effetto viene rieseguito solo quando cambia lang o title,
    // non a ogni rendering del componente che usa l'hook.
  }, [lang, title])
}
