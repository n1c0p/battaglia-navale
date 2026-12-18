# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Errore di regola del gioco."""


class GameError(Exception):
    """Violazione delle regole. `code` coincide con i codici d'errore del protocollo."""

    def __init__(self, code: str, message: str = ""):
        super().__init__(message or code)
        self.code = code
