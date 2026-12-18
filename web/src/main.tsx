// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Punto d'ingresso del client: carica font e stili, poi monta l'app React nella pagina.

// Font "Kalam" (grassetto, solo alfabeto latino) per i titoli in stile "scritto a mano":
// importare il CSS di @fontsource fa includere al bundler il file del font, senza CDN esterni.
import '@fontsource/kalam/latin-700.css'
// Font "Atkinson Hyperlegible Next", peso normale, pensato per la massima leggibilità del testo.
import '@fontsource/atkinson-hyperlegible-next/latin-400.css'
// Stesso font in grassetto, per enfasi e pulsanti.
import '@fontsource/atkinson-hyperlegible-next/latin-700.css'
// StrictMode: modalità di sviluppo di React che esegue controlli in più (per esempio monta,
// smonta e rimonta i componenti una volta in più) per far emergere effetti scritti male.
// In produzione non cambia nulla.
import { StrictMode } from 'react'
// createRoot crea la "radice" React collegata a un elemento del DOM reale.
import { createRoot } from 'react-dom/client'
// Componente principale dell'applicazione.
import App from './App'
// Foglio di stile globale: importarlo qui basta perché il bundler (Vite) lo inserisca nella pagina.
import './styles.css'

// Prende il <div id="root"> definito in index.html e ci disegna dentro l'app.
// Il "!" dice a TypeScript che l'elemento esiste di sicuro (getElementById può restituire null).
createRoot(document.getElementById('root')!).render(
  // L'intera app è avvolta in StrictMode per avere i controlli extra durante lo sviluppo.
  <StrictMode>
    <App />
  </StrictMode>,
)
