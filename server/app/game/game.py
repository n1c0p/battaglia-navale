# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Partita tra due giocatori: fasi, turni, vincitore.

`Game` è l'arbitro: decide quando si può piazzare e quando si può sparare, di chi è il
turno e chi ha vinto. Non sa nulla di rete o WebSocket: il server la usa chiamando i suoi
metodi e trasformando le `GameError` in messaggi d'errore per i client.
"""

# Annotazioni di tipo valutate in modo pigro (vedi types.py).
from __future__ import annotations

# Generatore casuale, per estrarre chi inizia a sparare.
import random

# Griglia di ciascun giocatore.
from app.game.board import Board

# Eccezione per le mosse non ammesse.
from app.game.errors import GameError

# Parametri della partita.
from app.game.rules import Rules

# Classe della nave (usata nelle annotazioni di tipo).
from app.game.ship import Ship

# Esito di un colpo.
from app.game.shot_result import ShotResult

# Tipo della fase: "placement", "battle" o "finished".
from app.game.types import Phase


class Game:
    """Partita tra i giocatori 0 e 1. `boards[i]` è la board del giocatore i.

    I giocatori sono identificati dagli indici 0 e 1; l'avversario di `player` è quindi
    sempre `1 - player`.

    Attributes:
        rules: regole condivise da entrambe le board.
        rng: generatore casuale (sostituibile nei test per avere risultati ripetibili).
        boards: le due griglie, una per giocatore.
        phase: fase corrente della partita.
        turn: indice del giocatore che deve sparare.
        winner: indice del vincitore, oppure None finché la partita non è finita.
    """

    def __init__(self, rules: Rules | None = None, rng: random.Random | None = None):
        """Crea una partita nuova in fase di piazzamento.

        Args:
            rules: regole da usare; se omesse quelle classiche.
            rng: generatore casuale; se omesso se ne crea uno nuovo.
        """
        # Assegnazione doppia: salva le regole (o quelle predefinite) sia nell'attributo
        # sia nella variabile locale `rules`, usata subito sotto per creare le board.
        self.rules = rules = rules or Rules()
        # Generatore casuale della partita.
        self.rng = rng or random.Random()
        # Una board per giocatore, entrambe con le stesse regole.
        self.boards = [Board(rules), Board(rules)]
        # Si parte sempre dal piazzamento delle flotte.
        self.phase: Phase = "placement"
        # Valore provvisorio: il vero primo turno viene estratto quando inizia la battaglia.
        self.turn = 0
        # Ancora nessun vincitore.
        self.winner: int | None = None

    def place(self, player: int, ships: list[Ship]) -> None:
        """Piazza la flotta di `player`; quando entrambi hanno piazzato inizia la battaglia.

        Args:
            player: indice del giocatore (0 o 1).
            ships: la sua flotta.

        Raises:
            GameError: `wrong_phase` se la partita non è in fase di piazzamento, oppure
                `invalid_placement` (da `Board.place_fleet`) se la flotta non è valida.
        """
        # Le navi si piazzano solo prima della battaglia.
        if self.phase != "placement":
            raise GameError("wrong_phase")
        # La validazione vera e propria (lunghezze, sovrapposizioni, bordi) la fa la board.
        self.boards[player].place_fleet(ships)
        # Se ora entrambe le board hanno la flotta, si passa alla battaglia.
        if all(b.ships for b in self.boards):
            self.phase = "battle"
            # Il primo a sparare viene estratto (0 o 1) dal server, così nessun client
            # può avvantaggiarsi.
            self.turn = self.rng.randrange(2)  # chi inizia lo decide il server, a caso

    def shoot(self, player: int, r: int, c: int) -> ShotResult:
        """Fa sparare `player` sulla cella (r, c) della board avversaria.

        Args:
            player: indice di chi spara (0 o 1).
            r: riga bersaglio.
            c: colonna bersaglio.

        Returns:
            L'esito del colpo.

        Raises:
            GameError: `wrong_phase` fuori dalla battaglia, `not_your_turn` se non tocca a
                `player`, oppure `bad_message`/`already_shot` da `Board.shoot`.
        """
        # Si spara solo durante la battaglia (non durante il piazzamento né a partita
        # finita).
        if self.phase != "battle":
            raise GameError("wrong_phase")
        # Un colpo per turno: chi non è di turno viene respinto.
        if player != self.turn:
            raise GameError("not_your_turn")
        # La board bersaglio è quella dell'avversario: con giocatori 0 e 1, `1 - player`
        # dà sempre l'altro.
        target = self.boards[1 - player]
        # Applica il colpo; se non è valido l'eccezione esce prima di toccare il turno.
        res = target.shoot(r, c)
        # Se l'avversario non ha più navi a galla la partita è finita e vince chi ha
        # sparato.
        if target.all_sunk:
            self.phase = "finished"
            self.winner = player
        # Altrimenti di norma il turno passa all'avversario, anche se il colpo è andato a
        # segno. Solo se la regola `extra_turn_on_hit` è attiva e il colpo non è acqua
        # (cioè "hit" o "sunk") chi ha sparato tiene il turno.
        elif not (self.rules.extra_turn_on_hit and res.result != "miss"):
            self.turn = 1 - player
        return res

    def resign(self, player: int) -> None:
        """`player` abbandona: la partita finisce e vince l'avversario.

        Ammesso in qualunque fase (ad esempio quando un giocatore lascia la stanza).
        """
        # La partita si chiude subito...
        self.phase = "finished"
        # ...e la vittoria va all'altro giocatore.
        self.winner = 1 - player
