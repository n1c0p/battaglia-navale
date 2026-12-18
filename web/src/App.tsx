// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Battle } from './components/Battle'
import { Lobby } from './components/Lobby'
import { Placement } from './components/Placement'
import { Waiting } from './components/Waiting'
import { detectLang, I18n, LANGS, translator, type Key, type Lang } from './i18n'
import { GameSocket, wsUrl } from './net/socket'
import { playSound } from './sound'
import { initialState, reducer, type Session } from './state/reducer'
import type { ClientMsg, ShipPos } from './state/types'

// Nel browser si salvano solo nick e token di sessione (SPEC §9): lingua e suoni
// valgono per la visita corrente.
const NICK_KEY = 'bn.nick'
const SESSION_KEY = 'bn.session'
const SOURCE_URL = 'https://github.com/n1c0p/battaglia-navale'

function loadSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')
    return typeof s?.code === 'string' && typeof s?.token === 'string' ? s : null
  } catch {
    return null
  }
}

function inviteFromPath(): string | null {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{5})\/?$/)
  return m ? m[1].toUpperCase() : null
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState, (s) => ({
    ...s,
    session: loadSession(),
  }))
  const [lang, setLang] = useState<Lang>(() => detectLang(null, navigator.languages))
  const [sound, setSound] = useState(false)
  const [nick, setNick] = useState(() => localStorage.getItem(NICK_KEY) ?? '')
  const [invite, setInvite] = useState(inviteFromPath)
  const [replaced, setReplaced] = useState(false)
  const socket = useRef<GameSocket | null>(null)

  const i18n = useMemo(() => ({ t: translator(lang), lang, setLang }), [lang])
  const { t } = i18n

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = t('title')
  }, [lang, t])

  useEffect(() => {
    if (state.session) localStorage.setItem(SESSION_KEY, JSON.stringify(state.session))
    else localStorage.removeItem(SESSION_KEY)
  }, [state.session])

  const send = useCallback((msg: ClientMsg) => socket.current?.send(msg) ?? false, [])

  // All'apertura (e a ogni riconnessione): riprendi la partita salvata o entra dal link.
  const latest = useRef({ state, nick, invite })
  useEffect(() => {
    latest.current = { state, nick, invite }
  })
  const onOpen = useCallback(() => {
    const { state: s, nick: n, invite: code } = latest.current
    if (s.session && (!code || code === s.session.code)) {
      dispatch({ type: 'resuming' })
      send({ t: 'resume', ...s.session })
    } else if (code && n.trim() && !s.session) {
      send({ t: 'join_room', code, nick: n.trim() })
    }
  }, [send])

  useEffect(() => {
    const s = new GameSocket(wsUrl(), {
      onMessage: (msg) => dispatch({ type: 'server', msg }),
      onOpen: () => {
        dispatch({ type: 'conn', status: 'open' })
        onOpen()
      },
      onDown: () => dispatch({ type: 'conn', status: 'reconnecting' }),
      onReplaced: () => setReplaced(true),
    })
    socket.current = s
    return () => s.close()
  }, [onOpen])

  // Suoni (se attivi): colpo, affondamento, vittoria
  const { lastShot, gameOver } = state
  useEffect(() => {
    if (sound && lastShot && lastShot.result !== 'miss') playSound(lastShot.result)
  }, [sound, lastShot])
  useEffect(() => {
    if (sound && gameOver?.winner === 'you') playSound('win')
  }, [sound, gameOver])

  // Messaggi d'errore: spariscono da soli
  useEffect(() => {
    if (!state.error) return
    const id = window.setTimeout(() => dispatch({ type: 'dismissError' }), 6000)
    return () => window.clearTimeout(id)
  }, [state.error])

  function saveNick() {
    const n = nick.trim()
    localStorage.setItem(NICK_KEY, n)
    return n
  }

  function backToLobby() {
    send({ t: 'leave' })
    dispatch({ type: 'left' })
    setInvite(null)
    history.replaceState(null, '', '/')
  }

  const opponent = state.mode === 'ai' ? t('computer') : (state.opponentNick ?? t('opponent'))
  const online = state.conn === 'open'

  let screen
  if (state.phase === null) {
    screen = (
      <Lobby
        nick={nick}
        setNick={setNick}
        invite={invite}
        disabled={!online || state.resuming}
        onAi={(level, adjacent) =>
          send({ t: 'create_room', nick: saveNick(), mode: 'ai', level, adjacent })
        }
        onCreate={(adjacent) => send({ t: 'create_room', nick: saveNick(), mode: 'pvp', adjacent })}
        onJoin={(code) => send({ t: 'join_room', code, nick: saveNick() })}
      />
    )
  } else if (state.phase === 'waiting') {
    screen = <Waiting code={state.session?.code ?? ''} onCancel={backToLobby} />
  } else if (state.phase === 'placement') {
    screen = (
      <Placement
        // nuova partita (rivincita) = nuovo componente con stato pulito
        key={state.placed ? 'placed' : 'placing'}
        placed={state.placed}
        myShips={state.myShips}
        waitingFor={state.mode === 'pvp' ? opponent : null}
        adjacent={state.adjacent}
        onReady={(ships: ShipPos[]) => {
          dispatch({ type: 'placeSent', ships })
          send({ t: 'place', ships })
        }}
        onLeave={backToLobby}
      />
    )
  } else {
    screen = (
      <Battle
        state={state}
        opponent={opponent}
        onShoot={(r, c) => send({ t: 'shoot', r, c })}
        onRematch={() => {
          if (send({ t: 'rematch' })) dispatch({ type: 'rematchSent' })
        }}
        onLeave={backToLobby}
        onNewGame={backToLobby}
      />
    )
  }

  return (
    <I18n.Provider value={i18n}>
      <div className="page">
        <header className="masthead">
          <h1>
            <a href="/" onClick={(e) => state.phase !== null && e.preventDefault()}>
              {t('title')}
            </a>
          </h1>
          <div className="tools">
            <button
              type="button"
              className="sound-toggle"
              aria-pressed={sound}
              onClick={() => setSound((v) => !v)}
            >
              <span aria-hidden="true">{sound ? '♪ ' : '× '}</span>
              {t('sound')}
            </button>
            <label className="lang">
              <span className="sr-only">{t('language')}</span>
              <select value={lang} onChange={(e) => i18n.setLang(e.target.value as Lang)}>
                {LANGS.map((l) => (
                  <option key={l} value={l}>
                    {l === 'it' ? 'Italiano' : 'English'}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>

        <div className="banners" aria-live="polite">
          {state.conn === 'reconnecting' && <p className="banner">{t('reconnecting')}</p>}
          {state.conn === 'connecting' && <p className="banner quiet">{t('connecting')}</p>}
          {state.opponentAway !== null && !state.gameOver && (
            <p className="banner">
              {state.opponentAway > 0
                ? t('opponentAway', { nick: opponent, s: state.opponentAway })
                : t('opponentAwayShort', { nick: opponent })}
            </p>
          )}
        </div>

        <main>{screen}</main>

        {state.error && (
          <div className="toast" role="alert">
            <p>{t(errKey(state.error))}</p>
            <button onClick={() => dispatch({ type: 'dismissError' })}>{t('close')}</button>
          </div>
        )}

        {replaced && (
          <div className="overlay" role="alertdialog" aria-labelledby="replaced-msg">
            <p id="replaced-msg">{t('replaced')}</p>
            <button className="primary" autoFocus onClick={() => location.reload()}>
              {t('useThisTab')}
            </button>
          </div>
        )}

        <footer>
          <a href={SOURCE_URL}>{t('source')}</a>
        </footer>
      </div>
    </I18n.Provider>
  )
}

const ERR_CODES = [
  'room_not_found',
  'room_gone',
  'room_full',
  'not_your_turn',
  'already_shot',
  'invalid_placement',
  'wrong_phase',
  'rate_limited',
  'bad_message',
]

function errKey(code: string): Key {
  return (ERR_CODES.includes(code) ? `err_${code}` : 'err_unknown') as Key
}
