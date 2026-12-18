#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Nicola Palmieri
#
# Rilascio sulla VPS, da tenere accanto a docker-compose.yml.
#   ./deploy.sh 0.2.0   imposta TAG=0.2.0 nel .env e installa quella versione
#   ./deploy.sh         reinstalla la versione già indicata nel .env
# Scarica l'immagine da ghcr.io, riavvia il container e controlla /healthz;
# esce con errore se l'app non risponde 200. Il riavvio azzera le partite in corso.
set -euo pipefail

TIMEOUT_S="${TIMEOUT_S:-60}"

cd "$(dirname "$0")"

# legge una variabile dal .env (formato KEY=valore)
env_get() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- || true; }

if [ $# -ge 1 ]; then
    version="${1#v}"
    if ! [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        echo "!!  versione non valida: '$1' (attesa X.Y.Z)" >&2
        exit 1
    fi
    touch .env
    grep -v '^TAG=' .env > .env.tmp || true
    echo "TAG=$version" >> .env.tmp
    mv .env.tmp .env
fi

current="$(env_get TAG)"
if [ -z "$current" ]; then
    echo "!!  nessuna versione: usa ./deploy.sh X.Y.Z" >&2
    exit 1
fi
for var in IMAGE HOST_BIND HOST_PORT ALLOWED_ORIGINS; do
    if [ -z "$(env_get "$var")" ]; then
        echo "!!  manca $var nel .env (modello: .env.example)" >&2
        exit 1
    fi
done
HEALTH_URL="http://$(env_get HOST_BIND):$(env_get HOST_PORT)/healthz"
echo "==> versione $current"

echo "==> docker compose pull"
docker compose pull

echo "==> docker compose up -d"
docker compose up -d

echo "==> attesa di $HEALTH_URL (max ${TIMEOUT_S}s)"
for ((i = 0; i < TIMEOUT_S; i++)); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL")" = "200" ]; then
        echo "==> OK: l'app risponde con la versione $current"
        docker compose ps
        exit 0
    fi
    sleep 1
done

echo "!!  /healthz non risponde 200 dopo ${TIMEOUT_S}s" >&2
docker compose logs --tail=50 app >&2
exit 1
