// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Si importa solo il tipo di useGame, per ricavare il tipo del suo valore di ritorno.
import type { useGame } from '../hooks/useGame'
// Le quattro schermate del gioco, una per fase.
import { Battle } from '../screens/battle/Battle'
import { Lobby } from '../screens/lobby/Lobby'
import { Placement } from '../screens/placement/Placement'
import { Waiting } from '../screens/waiting/Waiting'

/** Props del componente. */
interface Props {
  // Tutto ciò che restituisce useGame (stato, nick, invito, azioni...): ReturnType ne ricava
  // il tipo automaticamente, così non va riscritto a mano.
  game: ReturnType<typeof useGame>
  // Nome dell'avversario da mostrare (già calcolato da App).
  opponent: string
}

/**
 * Sceglie la schermata in base alla fase della partita.
 * Fasi: null (lobby), 'waiting' (attesa dell'avversario), 'placement' (piazzamento delle
 * navi), 'battle' e 'finished' (battaglia e fine partita, sulla stessa schermata).
 * Passa a ogni schermata solo i dati e le azioni che le servono.
 */
export function Screen({ game, opponent }: Props) {
  // Stato della partita e azioni del giocatore.
  const { state, actions } = game
  // Un ramo per fase: il componente restituisce il JSX della schermata giusta.
  switch (state.phase) {
    // Nessuna partita in corso: la lobby.
    case null:
      return (
        <Lobby
          // Nick digitato e funzione per aggiornarlo mentre l'utente scrive.
          nick={game.nick}
          setNick={game.setNick}
          // Codice d'invito dal link /r/CODICE, se presente.
          invite={game.invite}
          // Pulsanti disattivati se non siamo connessi o se stiamo riprendendo una partita.
          disabled={state.conn !== 'open' || state.resuming}
          // Azioni: gioca contro il computer, crea una stanza online, entra in una stanza.
          onAi={actions.playAi}
          onCreate={actions.createOnline}
          onJoin={actions.join}
        />
      )
    // Stanza creata, in attesa che entri l'avversario.
    case 'waiting':
      // Mostra il codice della stanza da condividere ('' se la sessione manca) e permette
      // di annullare tornando alla lobby.
      return <Waiting code={state.session?.code ?? ''} onCancel={actions.backToLobby} />
    // Piazzamento delle navi.
    case 'placement':
      return (
        <Placement
          // nuova partita (rivincita) = nuovo componente con stato pulito
          // Cambiare la prop key fa smontare e rimontare il componente da zero: il suo stato
          // interno (navi in mano, griglia in costruzione) viene azzerato. Succede quando
          // placed passa da true a false, cioè quando inizia una rivincita.
          key={state.placed ? 'placed' : 'placing'}
          // true se le navi sono già state confermate dal server.
          placed={state.placed}
          // Navi inviate al server (per ridisegnarle dopo la conferma).
          myShips={state.myShips}
          // In modalità online si mostra chi stiamo aspettando; contro il computer nessuno.
          waitingFor={state.mode === 'pvp' ? opponent : null}
          // Regola della partita: le navi possono toccarsi oppure no.
          adjacent={state.adjacent}
          // Conferma della disposizione e uscita verso la lobby.
          onReady={actions.place}
          onLeave={actions.backToLobby}
        />
      )
    // Tutte le altre fasi ('battle' e 'finished'): la schermata di battaglia.
    default:
      return (
        <Battle
          // Lo stato completo: griglie, turno, esito finale, rivincita...
          state={state}
          opponent={opponent}
          // Azioni: sparare, chiedere la rivincita, uscire.
          onShoot={actions.shoot}
          onRematch={actions.rematch}
          onLeave={actions.backToLobby}
        />
      )
  }
}
