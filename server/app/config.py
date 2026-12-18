# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Configurazione da variabili d'ambiente. Nessun segreto.

Tutti i valori vengono letti una sola volta, quando il modulo viene importato.
In produzione le variabili arrivano da un file ``.env`` caricato dal servizio;
in sviluppo valgono i default scritti qui. Il file non contiene password,
chiavi o token: solo parametri di funzionamento, quindi può stare nel repository.
"""

# os.environ dà accesso alle variabili d'ambiente del processo.
import os

# Path rappresenta un percorso del filesystem in modo indipendente dal sistema operativo.
from pathlib import Path

# Rules raccoglie le regole di gioco configurabili (navi a contatto, turno extra...).
from app.game import Rules


def _flag(name: str, default: bool) -> bool:
    """Legge una variabile d'ambiente booleana.

    Args:
        name: nome della variabile d'ambiente.
        default: valore usato se la variabile non è impostata.

    Returns:
        True se il valore è "1", "true", "yes" o "on" (senza distinzione tra
        maiuscole e minuscole e ignorando gli spazi), altrimenti False.
    """
    # Se la variabile manca si usa il default convertito in stringa ("True"/"False"),
    # così passa dalla stessa normalizzazione; strip() toglie spazi e a capo e
    # lower() rende il confronto insensibile alle maiuscole.
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


def _num(name: str, default: float) -> float:
    """Legge una variabile d'ambiente numerica.

    Args:
        name: nome della variabile d'ambiente.
        default: valore usato se la variabile non è impostata.

    Returns:
        Il valore come float. Un valore non numerico solleva ValueError all'avvio,
        così un errore di configurazione si vede subito invece che durante il gioco.
    """
    # float() accetta sia la stringa letta dall'ambiente sia il default numerico.
    return float(os.environ.get(name, default))


# Regole di gioco valide per tutte le stanze create da questo server.
RULES = Rules(
    # Se True le navi possono toccarsi (anche in diagonale); default: ammesso.
    allow_adjacent=_flag("ALLOW_ADJACENT_SHIPS", True),
    # Se True chi colpisce una nave tira di nuovo; default: turno alternato.
    extra_turn_on_hit=_flag("EXTRA_TURN_ON_HIT", False),
)

# Nessun default: senza ALLOWED_ORIGINS il server rifiuta ogni WebSocket (vedi main.py).
# La variabile è una lista separata da virgole (es. "https://a.eu,https://b.eu"):
# split(",") la divide, strip() toglie gli spazi attorno a ogni voce e la condizione
# finale scarta le voci vuote (per esempio una virgola finale o la variabile assente).
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
# Livello dei log ("DEBUG", "INFO", "WARNING"...): il modulo logging vuole il nome maiuscolo.
LOG_LEVEL = os.environ.get("LOG_LEVEL", "info").upper()
# Cartella del frontend compilato. Di default è <radice del repo>/web/dist:
# __file__ è server/app/config.py, resolve() lo rende assoluto e parents[2]
# risale di due livelli (app -> server -> radice del repository).
STATIC_DIR = Path(os.environ.get("STATIC_DIR", Path(__file__).resolve().parents[2] / "web/dist"))

# Numero massimo di stanze contemporanee: limita la memoria usata dal server.
MAX_ROOMS = int(_num("MAX_ROOMS", 500))
# Dimensione massima di un messaggio WebSocket (4 KB): i messaggi legittimi sono
# molto più piccoli, quindi un frame più grande è un errore o un tentativo di abuso.
MAX_FRAME_BYTES = 4096
GRACE_S = _num("GRACE_S", 60)  # finestra di riconnessione
TURN_TIMEOUT_S = _num("TURN_TIMEOUT_S", 0)  # 0 = disattivato
# Pausa in secondi prima che il computer spari, per rendere leggibile la sua mossa.
AI_DELAY_S = _num("AI_DELAY_S", 0.6)
# Una stanza in attesa del secondo giocatore viene eliminata dopo 15 minuti.
WAITING_TTL_S = 15 * 60
# Una stanza senza attività viene eliminata dopo 30 minuti.
IDLE_TTL_S = 30 * 60
# Ogni quanti secondi gira la pulizia periodica delle stanze scadute (vedi main.py).
CLEANUP_EVERY_S = 60

# Rate limit per connessione (token bucket, vedi app.ws.connection):
# in media 20 messaggi al secondo...
RATE_PER_S = 20
# ...con picchi fino a 40 messaggi consecutivi.
RATE_BURST = 40
RATE_MAX_VIOLATIONS = 10  # oltre: chiusura della connessione
