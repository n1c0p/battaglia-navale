# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Protocollo WebSocket v1: validazione dei messaggi client -> server.

I messaggi server -> client sono dict semplici costruiti in app.rooms e app.ws.

Ogni messaggio in arrivo è testo JSON con un campo ``t`` che ne indica il tipo.
``parse`` lo trasforma in uno dei modelli di ``messages.py`` oppure solleva un
errore di validazione; ``error`` costruisce il messaggio d'errore da rimandare
al client. Un messaggio non valido produce un ``error`` ma non chiude la connessione.
"""

# Permette di scrivere le annotazioni di tipo senza valutarle subito.
from __future__ import annotations

# TypeAdapter permette di validare con pydantic un tipo qualsiasi (qui un'unione
# di modelli) e non solo una singola classe BaseModel.
from pydantic import TypeAdapter

# Importa i modelli dei messaggi per riesportarli: chi usa il protocollo scrive
# "from app.protocol import Shoot" senza conoscere i file interni del pacchetto.
from app.protocol.messages import (
    ClientMessage,
    CreateRoom,
    JoinRoom,
    Leave,
    Ping,
    Place,
    Rematch,
    Resume,
    ShipIn,
    Shoot,
)

# Il validatore viene costruito una volta sola all'import, perché crearlo ha un
# costo; poi viene riusato per ogni messaggio ricevuto.
_adapter: TypeAdapter[ClientMessage] = TypeAdapter(ClientMessage)


def parse(text: str) -> ClientMessage:
    """Valida un frame JSON. Solleva pydantic.ValidationError se non valido.

    Args:
        text: il contenuto testuale del frame WebSocket ricevuto.

    Returns:
        L'istanza del modello corrispondente al campo ``t`` (es. ``Shoot``).

    Raises:
        pydantic.ValidationError: se il testo non è JSON valido, se ``t`` è
            sconosciuto, se manca un campo, se c'è un campo in più o se un
            valore non rispetta i vincoli.
    """
    # validate_json analizza il JSON e lo valida in un solo passaggio, senza
    # creare prima un dict intermedio con json.loads.
    return _adapter.validate_json(text)


def error(code: str, message: str = "") -> dict:
    """Costruisce un messaggio d'errore da inviare al client.

    Args:
        code: codice macchina dell'errore (es. "bad_message", "rate_limited").
        message: descrizione leggibile; se vuota si usa il codice stesso.

    Returns:
        Un dict pronto per essere inviato come JSON, con ``t`` uguale a "error".
    """
    # "message or code" garantisce che il campo message non sia mai vuoto.
    return {"t": "error", "code": code, "message": message or code}


# Elenco dei nomi pubblici del pacchetto: è ciò che esporta "from app.protocol import *"
# e dice ai linter che gli import sopra sono riesportazioni volute, non inutilizzati.
__all__ = [
    "ClientMessage",
    "CreateRoom",
    "JoinRoom",
    "Leave",
    "Ping",
    "Place",
    "Rematch",
    "Resume",
    "ShipIn",
    "Shoot",
    "error",
    "parse",
]
