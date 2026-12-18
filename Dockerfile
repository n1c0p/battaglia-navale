# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri

# --- Stage 1: build del frontend (stessa versione Node della CI: web/.nvmrc) ---
FROM node:26-slim AS web-build
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# --- Stage 2: runtime Python ---
FROM python:3.12-slim
LABEL org.opencontainers.image.source="https://github.com/n1c0p/battaglia-navale" \
      org.opencontainers.image.description="Battaglia Navale online: FastAPI + React" \
      org.opencontainers.image.licenses="GPL-3.0-or-later"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    STATIC_DIR=/app/web/dist

WORKDIR /app
COPY server/requirements.txt ./
RUN pip install -r requirements.txt
COPY server/pyproject.toml server/
COPY server/app server/app
COPY LICENSE ./
RUN pip install --no-deps ./server && rm -rf server
COPY --from=web-build /web/dist web/dist

RUN useradd --system --uid 10001 --no-create-home app
USER app

EXPOSE 8000
# Controllo di salute interno al container (porta dell'app, non del host)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/healthz')"]
# Un solo worker: le stanze vivono in RAM (SPEC §2). Frame WebSocket max 4 KB.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", \
     "--ws-max-size", "4096", "--no-server-header"]
