// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useMemo memorizza un valore calcolato; useState conserva uno stato locale del componente.
import { useMemo, useState } from 'react'
// Hook che aggiorna lingua di <html> e titolo della scheda.
import { useDocumentMeta } from './hooks/useDocumentMeta'
// Hook principale: connessione al server, stato della partita e azioni del giocatore.
import { useGame } from './hooks/useGame'
// Hook che suona gli effetti (colpito, affondato, vittoria) quando i suoni sono accesi.
import { useGameSounds } from './hooks/useGameSounds'
// Traduzioni: rilevamento della lingua, contesto I18n, funzione che crea il traduttore, tipo Lang.
import { detectLang, I18n, translator, type Lang } from './i18n'
// Pezzi del layout della pagina, uno per file.
import { Banners } from './layout/Banners'
import { ErrorToast } from './layout/ErrorToast'
import { Footer } from './layout/Footer'
import { Header } from './layout/Header'
import { ReplacedOverlay } from './layout/ReplacedOverlay'
import { Screen } from './layout/Screen'

/**
 * Radice dell'app: lingua, suoni e layout attorno alla schermata corrente.
 *
 * Non contiene logica di gioco: la prende da useGame e si limita a comporre i pezzi della
 * pagina (testata, avvisi, schermata della fase, toast d'errore, overlay, piè di pagina) e a
 * fornire a tutti, tramite contesto, la lingua scelta.
 */
export default function App() {
  // Stato della partita, connessione e azioni: tutto ciò che riguarda il gioco.
  const game = useGame()
  // Estrae lo stato per comodità (si usa spesso qui sotto).
  const { state } = game
  // Lingua e suoni valgono per la visita corrente (non vengono salvati: SPEC §9)
  // Lingua iniziale: useState con inizializzazione pigra, detectLang gira solo al primo rendering.
  // Il primo argomento null significa "nessuna lingua salvata"; si usano quindi le lingue
  // preferite del browser (navigator.languages), con l'italiano come ripiego.
  const [lang, setLang] = useState<Lang>(() => detectLang(null, navigator.languages))
  // Suoni: spenti di default (il browser permette l'audio solo dopo un gesto dell'utente).
  const [sound, setSound] = useState(false)

  // Valore del contesto delle traduzioni: traduttore per la lingua corrente, lingua e setter.
  // useMemo ricrea l'oggetto solo quando cambia lang: se lo si ricreasse a ogni rendering,
  // tutti i componenti che leggono il contesto verrebbero ridisegnati inutilmente.
  const i18n = useMemo(() => ({ t: translator(lang), lang, setLang }), [lang])
  // t(chiave) restituisce il testo tradotto; serve anche qui in App.
  const { t } = i18n
  // Tiene <html lang> e il titolo della scheda allineati alla lingua scelta.
  useDocumentMeta(lang, t('title'))
  // Suona gli effetti in base allo stato della partita, se i suoni sono accesi.
  useGameSounds(sound, state)

  // Nome dell'avversario da mostrare: "Computer" contro l'IA, altrimenti il suo nick; se il nick
  // non è ancora noto (avversario non ancora entrato) si usa la parola generica "avversario".
  const opponent = state.mode === 'ai' ? t('computer') : (state.opponentNick ?? t('opponent'))

  // JSX: descrive l'interfaccia. Tutto è avvolto da I18n.Provider, che rende il valore i18n
  // disponibile a ogni componente discendente tramite useI18n(), senza passarlo come prop.
  return (
    <I18n.Provider value={i18n}>
      <div className="page">
        {/* Testata: titolo, interruttore dei suoni e selettore della lingua.
            inGame (fase diversa da null = non siamo nella lobby) impedisce che il clic sul
            titolo ricarichi la pagina durante una partita. Il toggle inverte lo stato dei
            suoni usando la forma "a funzione" di setSound, che riceve il valore precedente. */}
        <Header
          inGame={state.phase !== null}
          sound={sound}
          onToggleSound={() => setSound((v) => !v)}
        />
        {/* Avvisi di connessione (nostra e dell'avversario). */}
        <Banners state={state} opponent={opponent} />
        <main>
          {/* Schermata della fase corrente: lobby, attesa, piazzamento o battaglia. */}
          <Screen game={game} opponent={opponent} />
        </main>
        {/* Rendering condizionale con &&: il toast compare solo se c'è un errore. Se
            state.error è null, l'espressione vale null e React non disegna nulla. */}
        {state.error && <ErrorToast code={state.error} onClose={game.actions.dismissError} />}
        {/* Overlay che blocca questa scheda se la partita è stata ripresa in un'altra. */}
        {game.replaced && <ReplacedOverlay />}
        {/* Piè di pagina con il link al codice sorgente. */}
        <Footer />
      </div>
    </I18n.Provider>
  )
}
