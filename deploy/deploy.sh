#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
#
# Rilascio sulla VPS: aggiorna il codice, ricostruisce e riavvia il container,
# poi controlla /healthz. Esce con errore se l'app non risponde 200.
# Nota: il riavvio azzera le partite in corso (stanze in memoria).
set -euo pipefail

HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8600/healthz}"
TIMEOUT_S="${TIMEOUT_S:-60}"

cd "$(dirname "$0")/.."

echo "==> git pull"
git pull --ff-only

echo "==> docker compose up -d --build"
docker compose up -d --build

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
