# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Interfaccia minima di una connessione vista da una stanza."""

from __future__ import annotations

from typing import Protocol


class Conn(Protocol):
    async def send(self, msg: dict) -> None: ...
