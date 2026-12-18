// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { inviteFromPath, loadNick, loadSession, saveNick, saveSession } from '../lib/storage'
import { GameSocket, wsUrl } from '../net/socket'
import { initialState, reducer } from '../state/reducer'
import type { ClientMsg, ShipPos } from '../state/types'

const ERROR_TIMEOUT_MS = 6000

/** Stato della partita, connessione al server e azioni del giocatore. */
export function useGame() {
  const [state, dispatch] = useReducer(reducer, initialState, (s) => ({
    ...s,
    session: loadSession(),
  }))
  const [nick, setNick] = useState(loadNick)
  const [invite, setInvite] = useState(inviteFromPath)
  const [replaced, setReplaced] = useState(false)
  const socket = useRef<GameSocket | null>(null)

  useEffect(() => saveSession(state.session), [state.session])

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

  // Messaggi d'errore: spariscono da soli
  useEffect(() => {
    if (!state.error) return
    const id = window.setTimeout(() => dispatch({ type: 'dismissError' }), ERROR_TIMEOUT_MS)
    return () => window.clearTimeout(id)
  }, [state.error])

  function rememberNick() {
    const n = nick.trim()
    saveNick(n)
    return n
  }

  const actions = {
    playAi: (level: number, adjacent: boolean) =>
      send({ t: 'create_room', nick: rememberNick(), mode: 'ai', level, adjacent }),
    createOnline: (adjacent: boolean) =>
      send({ t: 'create_room', nick: rememberNick(), mode: 'pvp', adjacent }),
    join: (code: string) => send({ t: 'join_room', code, nick: rememberNick() }),
    place: (ships: ShipPos[]) => {
      dispatch({ type: 'placeSent', ships })
      send({ t: 'place', ships })
    },
    shoot: (r: number, c: number) => send({ t: 'shoot', r, c }),
    rematch: () => {
      if (send({ t: 'rematch' })) dispatch({ type: 'rematchSent' })
    },
    backToLobby: () => {
      send({ t: 'leave' })
      dispatch({ type: 'left' })
      setInvite(null)
      history.replaceState(null, '', '/')
    },
    dismissError: () => dispatch({ type: 'dismissError' }),
  }

  return { state, nick, setNick, invite, replaced, actions }
}
