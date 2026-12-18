**English** | [Italiano](README.it.md)

# Battaglia Navale online

[![License: GPLv3+](https://img.shields.io/badge/license-GPLv3%2B-blue)](LICENSE)
[![Release](https://img.shields.io/github/v/tag/n1c0p/battaglia-navale?label=release&color=orange)](https://github.com/n1c0p/battaglia-navale/tags)
[![CI](https://img.shields.io/github/actions/workflow/status/n1c0p/battaglia-navale/ci.yml?branch=main&label=CI&logo=github)](https://github.com/n1c0p/battaglia-navale/actions/workflows/ci.yml)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-3776AB?logo=python&logoColor=white)](server/pyproject.toml)
[![FastAPI](https://img.shields.io/badge/FastAPI-WebSocket-009688?logo=fastapi&logoColor=white)](server/app/main.py)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](web/package.json)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](web/package.json)
[![Docker image](https://img.shields.io/badge/image-ghcr.io-2496ED?logo=docker&logoColor=white)](https://github.com/n1c0p/battaglia-navale/pkgs/container/battaglia-navale)

A Battleship web app: play against the computer (AI with 4 difficulty levels) or online
against another person through an invite link or a room code, with no install and no
account. An authoritative FastAPI server, a React + Vite client, one Docker container behind
nginx. The interface is in Italian (default) and English.

Full specification: [English](docs/SPEC.en.md) | [Italiano (original)](docs/SPEC.md).

## Screenshots

| Lobby | Fleet placement |
|---|---|
| ![Lobby: name, ship rule, AI level, online game](docs/screenshots/lobby.jpg) | ![Fleet placement with preview and ship list](docs/screenshots/placement.jpg) |
| **Battle** | **How to read the game** |
| ![Battle: hits, sunk ships, last shot circled](docs/screenshots/battle.jpg) | ![Legend window with marks and room rules](docs/screenshots/legend.jpg) |
| **Game over** | **Mobile** |
| ![Victory with every enemy ship sunk and certain water marked](docs/screenshots/gameover.jpg) | <img src="docs/screenshots/mobile.jpg" alt="Battle on a phone screen" width="260"> |

## How to play

- **Rule**: in the lobby you choose whether ships may touch (default: yes). It applies to the
  game you create, online too; whoever joins through the link sees the rule during placement
  and battle.
- **Against the computer**: pick a level (Easy, Medium, Hard, Expert) and press Play.
- **Against a friend**: "Create online game" and send the `/r/CODE` link (or just the code).
- Place ships with mouse, touch or keyboard (arrows + Enter, R to rotate), or "Place randomly".
- **How to read the game**: the link under the turn indicator opens a window with the legend
  (water, hit, sunk, last shot, certain water) and the rules of the room.
- When the game ends: Rematch (online, both players must agree) or Back to lobby.
- If the connection drops, the client reconnects by itself and resumes the game; reloading the
  page does the same. A disconnected opponent has 60 seconds to come back, then loses by default.
- Optional sounds (hit, sunk, victory), synthesized in the browser, off by default.
- The browser stores only the nickname and the session token: language and sounds last for the
  current visit.

## Project layout

- `server/app/`: the server, one class per file, grouped by package:

  ```
  main.py, config.py   FastAPI app (/ws, /healthz, static files) and settings
  game/                game logic in plain Python: Rules, Ship, ShotResult, Board, Game, GameError
  ai/                  AI levels: base (1), hunt_target (2), parity (3), probability (4)
  protocol/            WebSocket protocol: validated fields and pydantic messages, parse()
  rooms/               in-memory rooms: Conn, Player, Room, RoomManager
  ws/                  WebSocket connections: Connection and the handler
  ```

  `game/` and `ai/` do not depend on FastAPI. Tests in `server/tests/` (pytest).
- `web/src/`: the React + TypeScript + Vite client, one component per file:

  ```
  App.tsx              composition only: language provider, layout, current screen
  hooks/               useGame (state, connection, player actions), useGameSounds, useDocumentMeta
  lib/storage.ts       what the browser stores: nickname, session token, invite link
  layout/              Header, SoundToggle, LanguageSelect, Banners, ErrorToast, ReplacedOverlay,
                       Footer, Screen (picks the screen from the game phase)
  screens/             lobby/, waiting/, placement/, battle/: one folder per screen
  components/          shared: Board, Legend, LegendSample, LeaveButton
  state/  net/  i18n/  reducer and protocol types, WebSocket with reconnection, translations
  ```

  Tests in `web/src/state/state.test.ts` (vitest).
- `deploy/`: production compose file, deploy script, nginx template.

## Development

```bash
cd server
uv venv -p 3.12 .venv            # or: python3.12 -m venv .venv
uv pip install -e ".[dev]"       # or: .venv/bin/pip install -e ".[dev]"
.venv/bin/ruff check . && .venv/bin/pytest
```

### Local server

```bash
cd server
ALLOWED_ORIGINS=http://localhost:5173 .venv/bin/uvicorn app.main:app --reload --port 8000
```

Endpoints: `GET /healthz` and the WebSocket `GET /ws` (protocol v1, [spec](docs/SPEC.en.md) §6). The
server must run with **a single worker**: rooms live in memory. Environment variables are listed
in `.env.example`; without `ALLOWED_ORIGINS` every WebSocket connection is refused.

Protocol notes beyond the spec:
- `create_room` accepts an optional `adjacent` (bool): whether ships may touch in that room.
  When omitted, `ALLOW_ADJACENT_SHIPS` applies. `room_joined` and `state` report it.
- `room_joined` also carries `level` (null in PvP).
- `opponent_left` (server → client): after the game ended the opponent left or lost the
  connection, so a rematch is not possible; if they come back, `opponent_reconnected` follows.
  A `rematch` towards an absent opponent gets `error` `wrong_phase`.
- `state` (after `resume`) contains: `code`, `you`, `mode`, `level`, `adjacent`, `phase`,
  `nick`, `opponent_nick`, `opponent_connected`, `placed`, `my_ships`, `shots_received`,
  `shots_fired`, `opponent_sunk` (`[{size, cells}]`), `turn`, `rematch_offered`,
  `rematch_sent` and, once the game is over, `game_over` (same content as that message).
- A connection replaced by a `resume` from another tab is closed with code 4000.
- Origin not allowed: handshake refused (403 / close 1008). Repeated rate-limit violations:
  close 1008.

HTTP responses: `Content-Security-Policy` (same-site resources only, WebSocket towards the
origins in `ALLOWED_ORIGINS`), `X-Content-Type-Options`, `Referrer-Policy: no-referrer`;
`index.html` with `Cache-Control: no-cache`, files in `/assets/` (hashed names) cached for a
year. nginx adds `Strict-Transport-Security`.

### Local web client

Requires Node 26 (LTS, see `web/.nvmrc`; the same version is used in CI and Docker).

```bash
cd web
npm ci
npm run dev        # http://localhost:5173, the /ws WebSocket is proxied to the server
npm run lint       # oxlint + type check (tsc)
npm test           # vitest
npm run build      # produces web/dist, served by FastAPI
```

The Vite proxy targets `ws://localhost:8000`; for another port:
`WS_TARGET=ws://localhost:8010 npm run dev`. Start the server with
`ALLOWED_ORIGINS=http://localhost:5173`.

Versions are pinned in `web/package.json` and were checked with `npm view` when the client was
created: React 19.3, Vite 8.4, TypeScript 7.1, vitest 5.1. Linting uses **oxlint** (the default
of the current Vite template) instead of eslint, because `typescript-eslint` does not support
TypeScript 7 yet.

### AI benchmark

```bash
cd server
.venv/bin/python scripts/benchmark_ai.py -n 1000
```

Average shots needed to sink a random fleet (1000 games, seed 42): level 1 ≈ 95, level 2 ≈ 59,
level 3 ≈ 52, level 4 ≈ 44. In head-to-head games each level beats the previous one
(98%, 67%, 70%).

With `--no-adjacent` (ships never touch; levels 2-4 skip the water around sunk ships),
500 games: level 1 ≈ 95, 2 ≈ 50, 3 ≈ 44, 4 ≈ 38; head-to-head 100%, 69%, 76%.

## Docker

The root `docker-compose.yml` is for development: it builds the image from source. Production
uses `deploy/docker-compose.yml`, which pulls the published image. Neither file contains
environment-specific values: everything comes from `.env` (template: `.env.example`).

Multi-stage image (`Dockerfile`): Node 26 builds `web/`, the `python:3.12-slim` runtime installs
the dependencies pinned in `server/requirements.txt` and serves API and frontend with a single
uvicorn worker (`--ws-max-size 4096`). The container runs as a non-root user with a read-only
filesystem; the health check is defined in the image (`HEALTHCHECK`).

Local run:

```bash
cp .env.example .env    # then in .env: ALLOWED_ORIGINS=http://localhost:8600
docker compose up -d --build
curl http://127.0.0.1:8600/healthz                     # {"status":"ok",...}
# open http://localhost:8600
docker compose down
```

After changing dependencies in `server/pyproject.toml`, regenerate the lock file:
`cd server && uv pip compile pyproject.toml --python-version 3.12 --python-platform x86_64-manylinux_2_28 -o requirements.txt`.

## Releases

Only releases are published to GitHub Container Registry, always with an explicit version
(no `latest`):

- a git tag `vX.Y.Z` → image `ghcr.io/n1c0p/battaglia-navale:X.Y.Z`. CI fails if `X.Y.Z` does
  not match the version in `server/pyproject.toml` and `web/package.json`;
- pull requests and pushes to `main` run tests and build the image without publishing it.

`main` is protected: changes go through a pull request with green CI.

To release: bump the version in both manifests through a pull request, then
`git tag v0.2.0 && git push origin v0.2.0` and wait for green CI.

## Deployment (VPS)

Architecture: browser → `https://tuo-dominio.example` → nginx on the host →
`127.0.0.1:8600` → container. The VPS **does not need the repository**: it only pulls the
released image.

On the VPS, in a dedicated folder (e.g. `~/apps/battaglia-navale/`), you only need:

- `docker-compose.yml`: a copy of [`deploy/docker-compose.yml`](deploy/docker-compose.yml);
- `.env` (never in the repository; template: [`.env.example`](.env.example)): the compose file
  takes everything from here. Required: `IMAGE` and `TAG` (image and installed version),
  `HOST_BIND` and `HOST_PORT` (where the container is reachable on the host; in production
  `127.0.0.1` and a free port), `ALLOWED_ORIGINS` (the public origin of the site, e.g.
  `https://tuo-dominio.example`). If one is missing, compose and `deploy.sh` stop;
- `deploy.sh`: a copy of [`deploy/deploy.sh`](deploy/deploy.sh); `./deploy.sh 0.2.0` writes the
  version into `.env`, pulls the image, restarts the container and checks `/healthz`.

nginx configuration on the host: template in
[`deploy/nginx/battaglia-navale.conf`](deploy/nginx/battaglia-navale.conf); replace the
`tuo-dominio.example` placeholder (HTTP→HTTPS redirect, TLS, HSTS, `/ws` proxy with WebSocket
upgrade and a 1 h timeout). It defines the `map $connection_upgrade`: remove it if it already
exists elsewhere.

Prerequisites for the administrator: DNS record pointing to the VPS, ports 80/443 open, a free
host port, nginx ≥ 1.25.1, a certificate issued before enabling the nginx file (e.g.
`certbot certonly --nginx -d tuo-dominio.example`), a public GHCR package (or
`docker login ghcr.io` on the VPS with a `read:packages` token).

First install:

```bash
mkdir -p ~/apps/battaglia-navale && cd ~/apps/battaglia-navale
curl -fsSLO https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/deploy/docker-compose.yml
curl -fsSLO https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/deploy/deploy.sh && chmod +x deploy.sh
curl -fsSL -o .env https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/.env.example
nano .env                      # set ALLOWED_ORIGINS to the real domain
./deploy.sh 0.1.2
```

Upgrade, or roll back to a previous version (it must already be published):

```bash
cd ~/apps/battaglia-navale
./deploy.sh 0.2.0              # or ./deploy.sh 0.1.2 to roll back
docker image prune             # optional: removes previous images
```

Restarting the container drops the games in progress: clients go back to the lobby with a
message. Final check: `curl -I http://tuo-dominio.example` (301),
`curl -s https://tuo-dominio.example/healthz` (200) and, in the browser's Network tab, the
`wss://…/ws` connection with status 101 staying open during a game.

## Credits

- Fonts [Kalam](https://fonts.google.com/specimen/Kalam) (Indian Type Foundry) and
  [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) (Braille Institute),
  both under the SIL Open Font License 1.1, bundled through the `@fontsource` packages and
  served by the container itself (no external CDN).
- Graphics (grid, ships, marks, favicon) drawn in CSS/SVG and sounds synthesized with Web Audio
  for this project: no third-party assets.

## License

Copyright (C) 2026 Nicola Palmieri.

Released under the **GNU General Public License v3.0 or later** (`GPL-3.0-or-later`).
Full text in [`LICENSE`](LICENSE).
