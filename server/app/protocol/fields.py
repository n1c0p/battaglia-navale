# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Campi validati e riusati dai messaggi: nickname, codice stanza, coordinate."""

from __future__ import annotations

import unicodedata
from typing import Annotated

from pydantic import AfterValidator, Field


def _clean_nick(v: str) -> str:
    v = "".join(ch for ch in v if not unicodedata.category(ch).startswith("C")).strip()
    if not 1 <= len(v) <= 20:
        raise ValueError("il nickname deve avere da 1 a 20 caratteri")
    return v


Nick = Annotated[str, Field(max_length=100), AfterValidator(_clean_nick)]


RoomCode = Annotated[str, Field(pattern=r"^[A-Za-z0-9]{5}$"), AfterValidator(lambda v: v.upper())]


Coord = Annotated[int, Field(ge=0, le=99)]  # i limiti veri li controlla app.game (Board)
