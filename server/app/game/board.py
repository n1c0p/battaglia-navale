# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Griglia di un giocatore: piazzamento della flotta e colpi ricevuti.

Ogni giocatore ha la propria board, che contiene le sue navi e i colpi sparati
dall'avversario. Solo il server conosce le board complete: ai client arrivano soltanto
gli esiti dei colpi, così nessuno può sbirciare la posizione delle navi avversarie.
"""

# Annotazioni di tipo valutate in modo pigro (vedi types.py).
from __future__ import annotations

# Generatore di numeri casuali, per il piazzamento automatico della flotta.
import random

# `Counter` conta quante volte compare ogni valore: serve a confrontare le flotte.
from collections import Counter

# Eccezione da sollevare quando una mossa viola le regole.
from app.game.errors import GameError

# Parametri della partita (dimensione griglia, flotta, adiacenza).
from app.game.rules import Rules

# Classe della nave.
from app.game.ship import Ship

# Esito di un colpo restituito da `shoot`.
from app.game.shot_result import ShotResult

# Alias di tipo: cella (riga, colonna) ed esito del colpo.
from app.game.types import Cell, ShotOutcome


def _touching(a: Cell, b: Cell) -> bool:
    """True se le celle `a` e `b` coincidono o si toccano, anche solo in diagonale.

    Due celle si toccano quando differiscono al massimo di 1 sia come riga sia come
    colonna: è l'intorno 3x3 centrato su una delle due.
    """
    # a[0]/b[0] sono le righe, a[1]/b[1] le colonne: entrambe le distanze devono essere <= 1.
    return abs(a[0] - b[0]) <= 1 and abs(a[1] - b[1]) <= 1


class Board:
    """Griglia di un giocatore con le sue navi e i colpi ricevuti.

    Attributes:
        rules: regole della partita (dimensione, flotta, adiacenza ammessa).
        ships: navi piazzate su questa griglia.
        shots: colpi ricevuti, da cella a esito ("miss", "hit" o "sunk").
    """

    def __init__(self, rules: Rules | None = None):
        """Crea una board vuota.

        Args:
            rules: regole da applicare; se omesse si usano quelle classiche.
        """
        # Se non vengono passate regole si usano quelle predefinite (griglia 10x10,
        # flotta 5-4-3-3-2).
        self.rules = rules or Rules()
        # All'inizio non c'è nessuna nave: verranno aggiunte da `place_fleet` o
        # `place_random`.
        self.ships: list[Ship] = []
        # Dizionario cella -> esito: permette di sapere in tempo costante se una cella è
        # già stata colpita e con quale risultato.
        self.shots: dict[Cell, ShotOutcome] = {}

    def in_bounds(self, r: int, c: int) -> bool:
        """True se la cella (r, c) sta dentro la griglia (da 0 a size-1 su entrambi gli assi)."""
        # Sia la riga sia la colonna devono essere comprese tra 0 (incluso) e size (escluso).
        return 0 <= r < self.rules.size and 0 <= c < self.rules.size

    def can_place(self, ship: Ship) -> bool:
        """Controlla se `ship` può essere aggiunta alle navi già presenti.

        La nave deve avere almeno una cella, stare tutta dentro la griglia, non
        sovrapporsi ad altre navi e, se le regole vietano l'adiacenza, non toccarle
        nemmeno in diagonale. Non modifica la board.

        Returns:
            True se il piazzamento è valido, False altrimenti.
        """
        # Una nave di lunghezza 0 o negativa non ha senso; inoltre ogni sua cella deve
        # cadere dentro la griglia (basta una cella fuori per scartarla).
        if ship.size < 1 or not all(self.in_bounds(r, c) for r, c in ship.cells):
            return False
        # Calcola una sola volta le celle della nuova nave (la property le ricalcola a
        # ogni accesso).
        cells = ship.cells
        # Confronta la nuova nave con ognuna di quelle già piazzate...
        for other in self.ships:
            # ...cella per cella della nave esistente...
            for a in other.cells:
                # ...contro ogni cella della nave nuova.
                for b in cells:
                    # Vietato sovrapporsi (stessa cella). Se l'adiacenza non è ammessa,
                    # è vietato anche toccarsi, diagonali comprese.
                    if a == b or (not self.rules.allow_adjacent and _touching(a, b)):
                        return False
        # Nessun conflitto trovato: la nave può essere piazzata.
        return True

    def place_fleet(self, ships: list[Ship]) -> None:
        """Valida e piazza un'intera flotta. Atomica: se fallisce la board resta vuota.

        Args:
            ships: le navi scelte dal giocatore, con posizione e orientamento.

        Raises:
            GameError: con codice `invalid_placement` se la flotta è già stata piazzata,
                se le lunghezze non corrispondono a quelle previste dalle regole o se una
                nave esce dalla griglia, si sovrappone o tocca un'altra quando vietato.
        """
        # La flotta si piazza una sola volta per partita: un secondo invio è un errore.
        if self.ships:
            raise GameError("invalid_placement", "flotta già piazzata")
        # Confronta le lunghezze come "multinsiemi": l'ordine non conta, ma il numero di
        # navi per ogni lunghezza deve essere identico a quello delle regole (es. due
        # navi da 3, non una né tre).
        if Counter(s.size for s in ships) != Counter(self.rules.fleet):
            raise GameError("invalid_placement", "la flotta non corrisponde alle regole")
        # Aggiunge le navi una alla volta, controllando ognuna contro quelle già messe.
        for s in ships:
            # Se una nave non è valida si annulla tutto quanto piazzato finora, così la
            # board non resta mai con una flotta a metà.
            if not self.can_place(s):
                self.ships = []
                raise GameError("invalid_placement", f"nave non valida: {s.to_dict()}")
            # Si salva una copia nuova della nave invece dell'oggetto ricevuto: così
            # `hits` parte sicuramente vuoto e chi ha passato la nave non può alterarla
            # dall'esterno durante la partita.
            self.ships.append(Ship(s.size, s.r, s.c, s.horizontal))

    def place_random(self, rng: random.Random | None = None) -> None:
        """Piazza la flotta in posizioni casuali valide, sostituendo quella presente.

        Args:
            rng: generatore casuale da usare; passarne uno con seme fisso rende il
                risultato ripetibile (utile nei test). Se omesso se ne crea uno nuovo.
        """
        # Usa il generatore ricevuto oppure ne crea uno nuovo.
        rng = rng or random.Random()
        # ponytail: tentativi casuali con riavvio; basta e avanza per 10x10 con 5 navi
        # Ripete l'intero piazzamento finché non riesce a mettere tutte le navi.
        while True:
            # Ogni tentativo parte da una griglia vuota.
            self.ships = []
            # Piazza prima le navi più grandi: sono le più difficili da far entrare, e
            # metterle quando la griglia è ancora libera riduce i fallimenti.
            for size in sorted(self.rules.fleet, reverse=True):
                # Fino a 200 posizioni casuali per questa nave.
                for _ in range(200):
                    # Orientamento a caso: 50% orizzontale, 50% verticale.
                    horizontal = rng.random() < 0.5
                    # Riga iniziale: se la nave è verticale occupa `size` righe, quindi
                    # la prima riga deve lasciare spazio sotto (si tolgono size-1 righe
                    # dall'intervallo); se è orizzontale va bene qualunque riga.
                    r = rng.randrange(self.rules.size - (0 if horizontal else size - 1))
                    # Colonna iniziale: stesso ragionamento, ma vale per le navi
                    # orizzontali, che si estendono verso destra.
                    c = rng.randrange(self.rules.size - (size - 1 if horizontal else 0))
                    # Costruisce la nave candidata nella posizione estratta.
                    ship = Ship(size, r, c, horizontal)
                    # Se non si sovrappone (e non tocca, se vietato) la tiene e passa
                    # alla nave successiva.
                    if self.can_place(ship):
                        self.ships.append(ship)
                        break
                # Il `for ... else` esegue questo ramo solo se il ciclo è finito senza
                # `break`, cioè se in 200 tentativi la nave non ha trovato posto: si
                # abbandona questo tentativo, le navi già messe bloccano lo spazio.
                else:
                    break
            # Se tutte le navi della flotta sono state piazzate il lavoro è finito;
            # altrimenti il `while` ricomincia da una griglia vuota.
            if len(self.ships) == len(self.rules.fleet):
                return

    def shoot(self, r: int, c: int) -> ShotResult:
        """Registra un colpo dell'avversario sulla cella (r, c) e ne restituisce l'esito.

        Args:
            r: riga bersaglio (0-9 su griglia 10x10).
            c: colonna bersaglio (0-9 su griglia 10x10).

        Returns:
            Un `ShotResult` con "miss", "hit" oppure "sunk" (in questo caso con la nave).

        Raises:
            GameError: `bad_message` se la cella è fuori griglia, `already_shot` se era
                già stata colpita.
        """
        # Coordinate fuori dalla griglia: il client ha mandato dati non validi.
        if not self.in_bounds(r, c):
            raise GameError("bad_message", "coordinate fuori dalla griglia")
        # Non si può sparare due volte sulla stessa cella: la mossa è rifiutata
        # e, siccome l'errore interrompe tutto, il turno resta a chi ha sparato.
        if (r, c) in self.shots:
            raise GameError("already_shot", "cella già colpita")
        # Cerca una nave che occupi la cella colpita.
        for ship in self.ships:
            if (r, c) in ship.cells:
                # Segna la cella come colpita su quella nave.
                ship.hits.add((r, c))
                # Se era l'ultima cella intatta la nave è affondata: si registra "sunk"
                # e si restituisce anche la nave, così può essere mostrata all'avversario.
                if ship.sunk:
                    self.shots[(r, c)] = "sunk"
                    return ShotResult("sunk", ship)
                # Altrimenti è un semplice colpo a segno: la nave resta nascosta.
                self.shots[(r, c)] = "hit"
                return ShotResult("hit")
        # Nessuna nave in quella cella: acqua.
        self.shots[(r, c)] = "miss"
        return ShotResult("miss")

    # Proprietà calcolata: si legge `board.all_sunk` senza parentesi.
    @property
    def all_sunk(self) -> bool:
        """True se tutta la flotta è affondata, cioè se il proprietario ha perso."""
        # `bool(self.ships)` evita un falso positivo: `all()` su una lista vuota vale True,
        # ma una board senza navi (flotta non ancora piazzata) non ha perso.
        return bool(self.ships) and all(s.sunk for s in self.ships)
