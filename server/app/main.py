# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
"""Applicazione FastAPI: /ws, /healthz, frontend statico con fallback SPA."""

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import config
from app.rooms import RoomManager
from app.ws_handler import handle

logging.basicConfig(level=config.LOG_LEVEL, format="%(asctime)s %(levelname)s %(name)s %(message)s")

# ponytail: stato in RAM, richiede un solo worker uvicorn (vedi SPEC §2)
manager = RoomManager()


async def _cleanup_loop() -> None:
    while True:
        await asyncio.sleep(config.CLEANUP_EVERY_S)
        manager.cleanup()


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(_cleanup_loop())
    yield
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/healthz")
async def healthz() -> dict:
    return {"status": "ok", "rooms": len(manager.rooms)}


@app.websocket("/ws")
async def ws_endpoint(websocket: WebSocket) -> None:
    await handle(websocket, manager)


if (config.STATIC_DIR / "index.html").is_file():
    index = config.STATIC_DIR / "index.html"

    @app.get("/r/{code}", include_in_schema=False)
    async def spa_room(code: str) -> FileResponse:
        return FileResponse(index)

    app.mount("/", StaticFiles(directory=config.STATIC_DIR, html=True), name="web")
