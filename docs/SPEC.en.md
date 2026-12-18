**English** | [Italiano](SPEC.md)

# Battaglia Navale online — Project specification

*English translation of [SPEC.md](SPEC.md), the original Italian specification. If the two differ, the Italian version prevails.*

Document meant as the initial brief for Claude Code. Goal: build a **Battleship web app** with games against the computer (multi-level AI) and **online games against a real opponent**, published at **https://tuo-dominio.example**, running on **Docker** behind an **nginx already running** on the VPS.

Work in stages (section 12), make small and frequent commits, and stop to ask only about the "Open decisions" (section 13) when no default exists.

---

## 1. Goals and non-goals

**Goals**
- Play against the computer with 4 difficulty levels.
- Play online against another person by sharing a link or a room code, without installing anything or creating an account.
- A single Docker container, easy to deploy and update (manual deploy with `git pull && docker compose up -d --build`).
- Authoritative server: the client cannot cheat.

**Non-goals (for now)**
- User accounts, login, leaderboards, ELO, chat, persistent database.
- Desktop client (PyQt6/Pygame). The protocol (section 6) is documented so that one can be added in the future without touching the server.
- Multi-worker/multi-node scalability.

---

## 1b. License

The project is **open source under the GNU GPL v3** (`GPL-3.0-or-later`).
- A `LICENSE` file in the root with the full official text of the GPLv3.
- License field in the manifests: `license = "GPL-3.0-or-later"` in `pyproject.toml`, `"license": "GPL-3.0-or-later"` in `web/package.json`.
- A short copyright header with the SPDX identifier (`# SPDX-License-Identifier: GPL-3.0-or-later`) at the top of the project's own source files.
- The `README.md` states the license.
- Use only dependencies with a GPLv3-compatible license (MIT, BSD, Apache-2.0 are fine). No code or assets copied from sources with an incompatible license. Graphics and sounds: only created from scratch or under a compatible free license, with attribution in the README.

---

## 2. Tech stack

| Part | Choice |
|---|---|
| Server | Python 3.12+, **FastAPI** + **uvicorn**, native WebSockets, **pydantic v2** to validate messages |
| Game logic and AI | Pure Python, **with no dependency on FastAPI** (modules testable from the terminal) |
| Client | **React + TypeScript + Vite**, always on the **latest stable versions** (see note below). Plain CSS, no heavy UI frameworks |
| Server tests | **pytest** (+ `httpx`/Starlette `TestClient` for WebSockets) |
| Client tests | **vitest** (at least for the state reducer and utilities) |
| Packaging | **Multi-stage Dockerfile** (frontend built with Node, Python runtime), a single container |
| CI | GitHub Actions: lint, tests, image build |

**Web client versions.** Use the **latest stable versions** of React and Vite (and of the related plugins, e.g. `@vitejs/plugin-react`, TypeScript, vitest). Do not trust versions recalled from memory: when creating `web/`, check the current versions (`npm view react version`, `npm view vite version`, or `npm create vite@latest`) and pin them in `package.json`. Choose a **Node LTS** version compatible with the requirements declared by Vite, and use the same one in the Dockerfile build stage and in CI. No deprecated packages. If a latest version breaks a dependency, flag it in a note in the README instead of silently rolling back.

State is **in memory only** (a dictionary of rooms). The server runs with **a single** uvicorn **worker**: this is a requirement, not an oversight, because the rooms live in RAM.

---

## 3. Repository structure

```
battaglianavale/
├── SPEC.md                      # this file
├── LICENSE                      # full text of the GNU GPL v3
├── README.md
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .gitignore
├── .env.example                 # only names and sample values, no secrets
├── .github/workflows/ci.yml
├── deploy/                      # VERSIONED: everything needed for releases
│   ├── nginx/battaglia-navale.conf
│   └── deploy.sh                # git pull + docker compose up -d --build + /healthz check
├── guide-vps/                   # LOCAL ONLY, NOT versioned (see 11b): do not create or touch
├── server/
│   ├── pyproject.toml           # or requirements.txt
│   ├── app/
│   │   ├── main.py              # FastAPI: /ws, /healthz, static + SPA fallback
│   │   ├── config.py            # environment variables
│   │   ├── protocol.py          # pydantic message models
│   │   ├── game.py              # Board, Ship, rules (zero web dependencies)
│   │   ├── ai.py                # levels 1-4
│   │   ├── rooms.py             # Room, RoomManager, tokens, timeouts, cleanup
│   │   └── ws_handler.py        # connection lifecycle, message dispatch
│   ├── scripts/
│   │   └── benchmark_ai.py      # AI vs AI games, average moves per level
│   └── tests/
└── web/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── net/socket.ts        # WebSocket + reconnection with backoff
        ├── state/               # useReducer, message types
        ├── components/          # Board, Placement, Lobby, Game, Toast...
        └── i18n/                # it.json, en.json
```

---

## 4. Game rules

- **10x10** grid, coordinates `r` (row 0-9) and `c` (column 0-9).
- Fleet: **5, 4, 3, 3, 2** cells (carrier, battleship, cruiser, submarine, destroyer).
- Ships are horizontal or vertical, do not go off the grid, and **do not overlap**. They may touch (flag `ALLOW_ADJACENT_SHIPS=true`).
- Players take turns firing, **one shot per turn**. The turn passes after every shot (flag `EXTRA_TURN_ON_HIT=false`).
- Result of a shot: `miss`, `hit`, `sunk` (indicating which ship was sunk).
- The first player to sink all the opponent's ships wins.
- Who starts is decided **at random by the server**.
- Shot on an already targeted cell: **error** (`already_shot`), the turn does not pass.

The rules are centralized in `game.py` and `config.py` so that variants can be changed without touching anything else.

---

## 5. Architecture and core security principle

```
Browser A ──┐
            ├── wss:// ── nginx (host) ── 127.0.0.1:8600 ── container (FastAPI)
Browser B ──┘                                              ├── /ws        WebSocket
                                                           ├── /healthz   health check
                                                           └── /*         static frontend (SPA)
```

**The server is the referee and the only one that knows the boards.**
- The client sends the server its own layout (`place`) and after that only `shoot(r,c)`.
- The server **never sends** the position of the ships to the opponent, except at the end of the game (reveal) or for sunk ships.
- The server validates everything: correct phase, correct turn, legal positions, no repeated shot.
- In games against the AI, the AI runs **on the server** (reusing `game.py`/`ai.py`); the client does not know the AI's ships.

---

## 6. WebSocket protocol (version 1)

Endpoint: `GET /ws` (upgrade to WebSocket). **JSON** messages, one object per frame, always with a `t` (type) field. Maximum frame size: **4 KB**. All incoming messages must be validated with pydantic; an invalid message produces an `error` and does not bring down the connection.

### Client → Server

| `t` | Fields | Notes |
|---|---|---|
| `create_room` | `nick`, `mode` (`"pvp"` \| `"ai"`), `level` (1-4, only if `ai`) | Creates a room and assigns a token |
| `join_room` | `code`, `nick` | Joins an existing PvP room |
| `resume` | `code`, `token` | Reconnection after a network drop |
| `place` | `ships`: `[{size, r, c, horizontal}]` | Confirms the layout (implies "ready") |
| `shoot` | `r`, `c` | Only on your own turn |
| `rematch` | — | Rematch request (needs both players to agree in PvP) |
| `leave` | — | Voluntary leave |
| `ping` | — | Application-level heartbeat |

### Server → Client

| `t` | Fields | Notes |
|---|---|---|
| `room_joined` | `code`, `token`, `you` (`"A"`\|`"B"`), `mode`, `opponent_nick?` | Secret token, to be stored in `localStorage` |
| `opponent_joined` | `nick` | |
| `phase` | `phase` (`"waiting"`\|`"placement"`\|`"battle"`\|`"finished"`) | |
| `placement_ok` | — | Layout accepted; waiting for the opponent |
| `battle_start` | `you_first` | |
| `shot_result` | `by` (`"you"`\|`"opp"`), `r`, `c`, `result`, `sunk?`: `{size, cells}` | For `by:"opp"` it reveals nothing beyond the outcome |
| `turn` | `who` (`"you"`\|`"opp"`) | |
| `game_over` | `winner` (`"you"`\|`"opp"`), `reason` (`"all_sunk"`\|`"resign"`\|`"timeout"`), `opponent_ships` | Here (and only here) the ships are revealed |
| `opponent_disconnected` | `grace_s` | The opponent lost the connection |
| `opponent_reconnected` | — | |
| `state` | full snapshot (own board, shots fired and received, phase, turn) | Sent after `resume` |
| `rematch_offered` / `rematch_start` | — | |
| `error` | `code`, `message` | Codes: `bad_message`, `room_not_found`, `room_full`, `not_your_turn`, `already_shot`, `invalid_placement`, `wrong_phase`, `rate_limited` |
| `pong` | — | |

### Typical PvP flow

1. A: `create_room` → `room_joined{code}`. A shares the link `https://tuo-dominio.example/r/CODE`.
2. B: `join_room` → both receive `opponent_joined` and `phase: placement`.
3. A and B: `place` → each receives `placement_ok`; when both are ready: `phase: battle` + `battle_start` + `turn`.
4. They alternate `shoot` → `shot_result` (to both) → `turn`.
5. End: `game_over` with the ships revealed.

The room code: **5 characters** from an unambiguous alphabet (no `0/O`, `1/I/L`), generated with `secrets`.

---

## 7. AI (server only, `ai.py`)

Common interface: `choose() -> (r, c)` and `feedback(r, c, result)`. Four levels:

1. **Easy**: random cell not yet targeted.
2. **Medium**: *hunt/target*. Random until it hits, then fires at the adjacent cells; after the second hit it follows the direction.
3. **Hard**: hunt/target + **checkerboard parity** during the hunt phase.
4. **Expert**: **probability map**. For each cell, count how many valid placements of the ships still afloat pass through it; placements covering hits already scored weigh more; fire at the cell with the highest score (ties broken at random).

Details:
- The AI places its own ships **at random** (legal placement).
- A pause of **~600 ms** before each AI move (`asyncio.sleep`), for a natural pace.
- `scripts/benchmark_ai.py` runs N AI vs AI games from the terminal and prints the average number of moves to win. Expected order of magnitude: level 1 ≈ 95, levels 2-3 ≈ 55-65, level 4 ≈ 45-50. Each level must be **measurably** better than the previous one.

---

## 8. Rooms, turns, disconnections (`rooms.py`)

- In-memory `RoomManager`: `dict[code, Room]`. Maximum number of rooms (e.g. 500) → `room_full`/appropriate error.
- **Session token** per player (`secrets.token_urlsafe`): used for `resume` and it is the only credential. It is never sent to the other player.
- **Disconnection**: when the WebSocket drops, the opponent receives `opponent_disconnected{grace_s}`. Grace window of **60 s**: if the player sends `resume` in time the game continues; otherwise the game is forfeited (`reason: "timeout"`).
- **Turn timeout** (optional, configurable, disabled by default): e.g. 60 s.
- **Cleanup**: periodic task that removes finished rooms or rooms inactive for > 30 minutes, and `waiting` rooms older than 15 minutes.
- All the state of a room must be protected with consistent concurrency handling (one lock per room or sequential event processing: no race between two simultaneous `shoot`s).

---

## 9. Security and robustness

- **`Origin` check** on the WebSocket handshake: accept only `https://tuo-dominio.example` (list in `ALLOWED_ORIGINS`; in development also `http://localhost:5173`). CORS does not protect WebSockets, so the check must be done by hand.
- **Rate limiting** per connection (e.g. 20 messages/s with a burst of 40); beyond that → `rate_limited`, and the connection is closed after repeated violations.
- Strict payload validation (pydantic), maximum frame size, nickname **1-20 characters**, stripped of control characters. The client renders nicknames as **text** (never `dangerouslySetInnerHTML`).
- No personal data: no accounts, no email. The browser stores only the `nick` and the session token in `localStorage`. No cookies, no tracking.
- Structured logs without sensitive data; the real IP comes from `X-Forwarded-For` set by nginx and must be used only for logging/rate limiting.
- Container run as a **non-root user**, read-only root filesystem if possible, no secrets in the image.
- Heartbeat: application-level ping every ~25 s from the client, so that idle proxies do not close the connection.

---

## 10. Web client

- **Screens**: Home/Lobby (nickname, "Play against the computer" with level selection, "Create online game", "Join with code"), Placement, Battle, Game over.
- **Placement**: click to place, `R` key (or button) to rotate, preview under the cursor, "Place randomly", "Reset", "Ready" buttons. Touch support (on mobile: Rotate button).
- **Battle**: two grids (yours with visible ships and hits taken; the opponent's with only hits and misses), a clear turn indicator, list of the opponent's fleet with the sunk ships.
- **Sharing**: "Copy invite link" button (`/r/CODE`). Opening the link with a nickname already saved joins directly; otherwise it asks for the nickname.
- **Automatic reconnection** with exponential backoff (1 s, 2 s, 4 s… max 10 s) using `resume` with the saved token; "Reconnecting…" banner.
- **Responsive** (grids that scale on narrow screens), **accessible**: hit = cross/marker, miss = dot (not just color), `aria-label` on the cells, keyboard navigation of the grid within reason.
- **i18n**: Italian (default) and English, chosen from the browser language + a selector.
- Optional sounds (hit, sinking, victory) with a mute toggle, **off by default**.
- The frontend is served by the same container; the server returns `index.html` for the `/r/*` routes (SPA fallback).

---

## 11. Docker and deploy

### Dockerfile (multi-stage, indicative)

1. `web-build` stage (current Node **LTS** image, same version as CI): `npm ci && npm run build` → `web/dist`.
2. Runtime stage (`python:3.12-slim`): installs the server dependencies, copies `server/app` and `web/dist` (served by FastAPI with `StaticFiles`), non-root user, `EXPOSE 8000`, command `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`.

### docker-compose.yml (indicative)

```yaml
services:
  app:
    build: .
    container_name: battaglianavale
    restart: unless-stopped
    ports:
      - "127.0.0.1:8600:8000"   # chosen host port: 8600
    environment:
      - ALLOWED_ORIGINS=https://tuo-dominio.example
      - LOG_LEVEL=info
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request;urllib.request.urlopen('http://localhost:8000/healthz')"]
      interval: 30s
      timeout: 5s
      retries: 3
```

The port is exposed **only on 127.0.0.1**: the only public entry point is nginx.

### nginx (`deploy/nginx/battaglia-navale.conf`)

nginx is **already running on the VPS host** (installed on the system, not in Docker) with other sites: only the configuration file for the new host needs to be provided, adapted to the existing convention (`sites-available`/`conf.d`). Do not touch the configuration of the other sites. Indicative:

```nginx
# If not already defined elsewhere in the http {} context, add:
# map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    listen 80;
    listen [::]:80;
    server_name tuo-dominio.example;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name tuo-dominio.example;

    # Certificate: same method already used for the other sites (e.g. certbot)
    ssl_certificate     /etc/letsencrypt/live/tuo-dominio.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tuo-dominio.example/privkey.pem;

    client_max_body_size 16k;

    location /ws {
        proxy_pass http://127.0.0.1:8600;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location / {
        proxy_pass http://127.0.0.1:8600;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

External prerequisites (the user's responsibility, not Claude Code's): DNS `A` record (and `AAAA` if used) for `tuo-dominio.example` pointing to the VPS; issuing the TLS certificate; checking that the host port is free; `nginx -t && nginx -s reload`.

### Updating

On the VPS: `git pull && docker compose up -d --build`. Optional later on: publish the image to GHCR from CI and run `docker compose pull`. Restarting the container wipes the games in progress (accepted): the client must show a clear message when the room no longer exists.

### CI (`.github/workflows/ci.yml`)

On push and pull request: install dependencies, lint (ruff for Python, eslint/tsc for the client), `pytest`, `vitest`, Docker image build.

---

## 11b. GitHub repository and secrets management

- Repo: **https://github.com/n1c0p/battaglia-navale** (`git@github.com:n1c0p/battaglia-navale.git`). It already exists and is empty (no commits, no GitHub-generated `README`/`LICENSE`/`.gitignore`). Claude Code starts by cloning it (or with `git init` + `git remote add origin`) and creates the first commit. Main branch: `main`.
- Small and frequent commits, one per stage or sub-stage, with clear messages (e.g. `feat:`, `fix:`, `docs:`, `chore:`).
- **`.gitignore` mandatory from the first commit**, at least:

```gitignore
# Python
__pycache__/
*.py[cod]
.venv/
venv/
.pytest_cache/
.ruff_cache/
.mypy_cache/
*.egg-info/

# Node
node_modules/
web/dist/

# Secrets and local environment
.env
.env.*
!.env.example

# Editor / OS
.vscode/
.idea/
.DS_Store

# Local VPS guides: not versioned
guide-vps/

# Misc
*.log
coverage/
```

- **Two different folders, do not mix them up.**
  - `deploy/` is **versioned** and contains what is needed for releases: the nginx configuration (`deploy/nginx/battaglia-navale.conf`, with no secrets) and `deploy/deploy.sh`, a minimal script that runs `git pull`, `docker compose up -d --build` and checks `http://127.0.0.1:8600/healthz` (exits with an error if it does not return 200). It is not included in the Docker image (`.dockerignore`).
  - `guide-vps/` is **not versioned**: it contains the deploy guide written by hand by the user (`DEPLOY-VPS.md`). It is in `.gitignore` and `.dockerignore` from the first commit. **Do not create, modify, move or commit anything in `guide-vps/`**, and do not reference it from code, CI or Docker.
- **No secrets in the code or in the repo**: no passwords, tokens, private keys, certificates. Configuration only via environment variables. `.env.example` lists the variable names (e.g. `ALLOWED_ORIGINS`, `LOG_LEVEL`) with harmless sample values. The real `.env`, if needed, lives only on the VPS and is not tracked.
- Consistent `.dockerignore`: excludes `.git`, `node_modules`, `.venv`, `__pycache__`, `.env*`, `web/dist`, `deploy`, `guide-vps`.
- **Manual deploy** on the VPS, documented in the `README.md`:

```bash
git pull
docker compose up -d --build
docker compose logs -f --tail=100 app   # check
```

  No automatic deploy pipeline for now: CI (section 11) only does lint, tests and the image build. Automatic deploy, or the image on GHCR, remain future improvements.

---

## 12. Work plan (stages)

1. **Repo skeleton** (empty GitHub repo): link to `origin`, `.gitignore` (section 11b, with `guide-vps/`), `.env.example`, `LICENSE` (official GPLv3 text), `README.md` with manual deploy instructions, folder structure, basic tooling, minimal CI. First commit on `main`.
2. **`game.py`** + unit tests: `Board`, placement (validation, random), `shoot`, end of game, configurable rules.
3. **`ai.py`** levels 1-4 + `benchmark_ai.py`: show with numbers that the levels are ordered by strength.
4. **Protocol** (`protocol.py`) and **WebSocket server**: vs AI mode first, then PvP rooms, tokens, `resume`, timeouts, cleanup, rate limiting, Origin check. Integration tests with two simulated clients.
5. **Web client**: lobby → placement → battle → game over; first against the AI, then PvP with invite link; reconnection; i18n; responsive.
6. **Docker**: multi-stage Dockerfile, compose, healthcheck, local test with `docker compose up`.
7. **Deploy**: nginx file and `deploy/deploy.sh` in `deploy/`, instructions in the README, `wss://` check, real test between two devices.
8. **Polish**: rematch, sounds, accessibility, error messages, documentation.

After each stage: green tests, commit, a short note in the README if anything changes for the user.

---

## 13. Open decisions (with defaults)

| Topic | Adopted default |
|---|---|
| Turn after a hit | Always passes (`EXTRA_TURN_ON_HIT=false`) |
| Adjacent ships | Allowed |
| Turn timeout | Disabled |
| Rematch | Yes, with the consent of both players |
| GitHub repo | `n1c0p/battaglia-navale`, already created and empty; Claude Code makes the first commit on `main` |
| Repo license | **GPLv3**, open source project. SPDX identifier: `GPL-3.0-or-later` |
| Nginx | **Confirmed: runs directly on the host** (not in a container). Proxies to `127.0.0.1:8600`, port published only on loopback |

## 14. Acceptance criteria

- `docker compose up --build` starts the app; `GET /healthz` returns 200.
- A complete game against the AI at each level, from start to finish, without errors.
- Two browsers on different devices play a complete game via invite link on `https://tuo-dominio.example`.
- A client that tries to fire out of turn, twice on the same cell, or with a malformed payload receives an error and the game is not corrupted.
- Closing and reopening the tab mid-game lets the player resume the same game (`resume`).
- By inspecting the WebSocket traffic, it is **not possible to infer** the position of the opponent's ships before the end.
- The tests (`pytest`, `vitest`) pass in CI; the benchmark shows AI levels in increasing order of strength.
