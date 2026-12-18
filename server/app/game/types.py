# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Tipi di base condivisi dalla logica di gioco.

Qui non c'è logica: solo alias di tipo, cioè nomi brevi e parlanti per strutture usate
ovunque nel pacchetto (board, navi, partita). Servono sia a chi legge il codice sia agli
strumenti di analisi statica (mypy, editor) per capire quali valori sono ammessi.
"""

# Rende le annotazioni di tipo "pigre" (valutate solo quando servono): permette di usare
# la sintassi moderna dei tipi e riferimenti a classi non ancora definite.
from __future__ import annotations

# `Literal` permette di dichiarare un tipo che accetta solo un insieme fisso di stringhe.
from typing import Literal

# Una cella della griglia è una coppia (riga, colonna): `r` da 0 a 9, `c` da 0 a 9 su una
# griglia standard 10x10. Si usa una tupla perché è immutabile e quindi può fare da chiave
# di un dizionario o elemento di un set (vedi `Board.shots` e `Ship.hits`).
Cell = tuple[int, int]


# Esito possibile di un colpo: "miss" = acqua, "hit" = colpito, "sunk" = colpito e
# affondato (era l'ultima cella intatta della nave). Sono le stesse stringhe che il server
# invia ai client nel protocollo WebSocket.
ShotOutcome = Literal["miss", "hit", "sunk"]


# Fase della partita: "placement" = i giocatori piazzano la flotta, "battle" = si spara a
# turni, "finished" = c'è un vincitore (flotta affondata o avversario che abbandona).
Phase = Literal["placement", "battle", "finished"]
