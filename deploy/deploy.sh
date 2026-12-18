#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
#
# Aggiornamento sulla VPS, da tenere accanto a docker-compose.yml (facoltativo:
# equivale a "docker compose pull && docker compose up -d" più il controllo).
# Scarica l'ultima immagine da ghcr.io, riavvia il container e controlla /healthz.
# Esce con errore se l'app non risponde 200. Il riavvio azzera le partite in corso.
set -euo pipefail

HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8600/healthz}"
TIMEOUT_S="${TIMEOUT_S:-60}"

cd "$(dirname "$0")"

echo "==> docker compose pull"
docker compose pull

echo "==> docker compose up -d"
docker compose up -d

echo "==> attesa di $HEALTH_URL (max ${TIMEOUT_S}s)"
for ((i = 0; i < TIMEOUT_S; i++)); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL")" = "200" ]; then
        echo "==> OK: l'app risponde"
        docker compose ps
        exit 0
    fi
    sleep 1
done

echo "!!  /healthz non risponde 200 dopo ${TIMEOUT_S}s" >&2
docker compose logs --tail=50 app >&2
exit 1
