// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import type { useGame } from '../hooks/useGame'
import { Battle } from '../screens/battle/Battle'
import { Lobby } from '../screens/lobby/Lobby'
import { Placement } from '../screens/placement/Placement'
import { Waiting } from '../screens/waiting/Waiting'

interface Props {
  game: ReturnType<typeof useGame>
  opponent: string
}

/** Sceglie la schermata in base alla fase della partita. */
export function Screen({ game, opponent }: Props) {
  const { state, actions } = game
  switch (state.phase) {
    case null:
      return (
        <Lobby
          nick={game.nick}
          setNick={game.setNick}
          invite={game.invite}
          disabled={state.conn !== 'open' || state.resuming}
          onAi={actions.playAi}
          onCreate={actions.createOnline}
          onJoin={actions.join}
        />
      )
    case 'waiting':
      return <Waiting code={state.session?.code ?? ''} onCancel={actions.backToLobby} />
    case 'placement':
      return (
        <Placement
          // nuova partita (rivincita) = nuovo componente con stato pulito
          key={state.placed ? 'placed' : 'placing'}
          placed={state.placed}
          myShips={state.myShips}
          waitingFor={state.mode === 'pvp' ? opponent : null}
          adjacent={state.adjacent}
          onReady={actions.place}
          onLeave={actions.backToLobby}
        />
      )
    default:
      return (
        <Battle
          state={state}
          opponent={opponent}
          onShoot={actions.shoot}
          onRematch={actions.rematch}
          onLeave={actions.backToLobby}
        />
      )
  }
}
