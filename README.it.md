[English](README.md) | **Italiano**

# Battaglia Navale online

[![License: GPLv3+](https://img.shields.io/badge/license-GPLv3%2B-blue)](LICENSE)
[![Release](https://img.shields.io/github/v/tag/n1c0p/battaglia-navale?label=release&color=orange)](https://github.com/n1c0p/battaglia-navale/tags)
[![CI](https://img.shields.io/github/actions/workflow/status/n1c0p/battaglia-navale/ci.yml?branch=main&label=CI&logo=github)](https://github.com/n1c0p/battaglia-navale/actions/workflows/ci.yml)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-3776AB?logo=python&logoColor=white)](server/pyproject.toml)
[![FastAPI](https://img.shields.io/badge/FastAPI-WebSocket-009688?logo=fastapi&logoColor=white)](server/app/main.py)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](web/package.json)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](web/package.json)
[![Docker image](https://img.shields.io/badge/image-ghcr.io-2496ED?logo=docker&logoColor=white)](https://github.com/n1c0p/battaglia-navale/pkgs/container/battaglia-navale)

Webapp di Battaglia Navale: si gioca contro il computer (IA con 4 livelli di difficoltà)
oppure online contro un'altra persona tramite link di invito o codice stanza, senza installare
nulla e senza account. Server FastAPI autorevole, client React + Vite, un solo container
Docker dietro nginx. L'interfaccia è in italiano (predefinito) e in inglese.

Specifica completa: [Italiano (originale)](docs/SPEC.md) | [English](docs/SPEC.en.md).

## Screenshot

Gli screenshot mostrano l'interfaccia in inglese; quella italiana è identica nei contenuti.

| Lobby | Piazzamento della flotta |
|---|---|
| ![Lobby: nome, regola delle navi, livello IA, partita online](docs/screenshots/lobby.jpg) | ![Piazzamento con anteprima ed elenco delle navi](docs/screenshots/placement.jpg) |
| **Battaglia** | **Come leggere la partita** |
| ![Battaglia: colpite, affondate, ultimo colpo cerchiato](docs/screenshots/battle.jpg) | ![Finestra legenda con segni e regole della stanza](docs/screenshots/legend.jpg) |
| **Fine partita** | **Mobile** |
| ![Vittoria con tutte le navi avversarie affondate e acqua sicura segnata](docs/screenshots/gameover.jpg) | <img src="docs/screenshots/mobile.jpg" alt="Battaglia sullo schermo di un telefono" width="260"> |

## Come si gioca

- **Regola**: in lobby scegli se le navi possono toccarsi (predefinito: sì). Vale per la
  partita che crei, anche online; chi entra con il link vede la regola nel piazzamento e in
  battaglia.
- **Contro il computer**: scegli il livello (Facile, Medio, Difficile, Esperto) e premi Gioca.
- **Contro un amico**: "Crea partita online" e manda il link `/r/CODICE` (o solo il codice).
- Piazzamento con mouse, tocco o tastiera (frecce + Invio, R per ruotare), oppure "Disponi a caso".
- **Come leggere la partita**: il link sotto l'indicatore del turno apre una finestra con la
  legenda (acqua, colpita, affondata, ultimo colpo, acqua sicura) e le regole della stanza.
- A fine partita: Rivincita (online serve il sì di entrambi) o Torna alla lobby.
- Se la connessione cade, il client si ricollega da solo e riprende la partita; ricaricare la
  pagina fa lo stesso. Un avversario disconnesso ha 60 secondi per rientrare, poi perde a
  tavolino.
- Suoni opzionali (colpo, affondamento, vittoria), sintetizzati nel browser, disattivati di
  default.
- Nel browser si salvano solo il nickname e il token di sessione: lingua e suoni valgono per la
  visita in corso.

## Struttura del progetto

- `server/app/`: il server, una classe per file, raggruppate per pacchetto:

  ```
  main.py, config.py   app FastAPI (/ws, /healthz, file statici) e configurazione
  game/                logica di gioco in Python puro: Rules, Ship, ShotResult, Board, Game, GameError
  ai/                  livelli dell'IA: base (1), hunt_target (2), parity (3), probability (4)
  protocol/            protocollo WebSocket: campi validati e messaggi pydantic, parse()
  rooms/               stanze in memoria: Conn, Player, Room, RoomManager
  ws/                  connessioni WebSocket: Connection e handler
  ```

  `game/` e `ai/` non dipendono da FastAPI. Test in `server/tests/` (pytest).
- `web/src/`: il client React + TypeScript + Vite, un componente per file:

  ```
  App.tsx              solo composizione: provider della lingua, layout, schermata corrente
  hooks/               useGame (stato, connessione, azioni del giocatore), useGameSounds, useDocumentMeta
  lib/storage.ts       cosa salva il browser: nickname, token di sessione, link di invito
  layout/              Header, SoundToggle, LanguageSelect, Banners, ErrorToast, ReplacedOverlay,
                       Footer, Screen (sceglie la schermata in base alla fase)
  screens/             lobby/, waiting/, placement/, battle/: una cartella per schermata
  components/          condivisi: Board, Legend, LegendSample, LeaveButton
  state/  net/  i18n/  reducer e tipi del protocollo, WebSocket con riconnessione, traduzioni
  ```

  Test in `web/src/state/state.test.ts` (vitest).
- `deploy/`: compose di produzione, script di deploy, modello di configurazione nginx.

## Sviluppo

```bash
cd server
uv venv -p 3.12 .venv            # oppure: python3.12 -m venv .venv
uv pip install -e ".[dev]"       # oppure: .venv/bin/pip install -e ".[dev]"
.venv/bin/ruff check . && .venv/bin/pytest
```

### Server in locale

```bash
cd server
ALLOWED_ORIGINS=http://localhost:5173 .venv/bin/uvicorn app.main:app --reload --port 8000
```

Endpoint: `GET /healthz` e il WebSocket `GET /ws` (protocollo v1, [specifica](docs/SPEC.md) §6).
Il server deve girare con **un solo worker**: le stanze vivono in memoria. Le variabili
d'ambiente sono elencate in `.env.example`; senza `ALLOWED_ORIGINS` ogni connessione
WebSocket viene rifiutata.

Note sul protocollo oltre la specifica:
- `create_room` accetta `adjacent` (bool, facoltativo): se le navi possono toccarsi in quella
  stanza. Se manca vale `ALLOW_ADJACENT_SHIPS`. `room_joined` e `state` lo riportano.
- `room_joined` contiene anche `level` (null in PvP).
- `opponent_left` (server → client): a partita finita l'avversario è uscito o ha perso la
  connessione, quindi la rivincita non è possibile; se rientra arriva `opponent_reconnected`.
  Una `rematch` verso un avversario assente riceve `error` `wrong_phase`.
- `state` (dopo `resume`) contiene: `code`, `you`, `mode`, `level`, `adjacent`, `phase`,
  `nick`, `opponent_nick`, `opponent_connected`, `placed`, `my_ships`, `shots_received`,
  `shots_fired`, `opponent_sunk` (`[{size, cells}]`), `turn`, `rematch_offered`,
  `rematch_sent` e, a partita finita, `game_over` (stesso contenuto del messaggio omonimo).
- Una connessione sostituita da un `resume` da un'altra scheda viene chiusa con codice 4000.
- Origin non ammesso: handshake rifiutato (403 / close 1008). Violazioni ripetute del rate
  limit: close 1008.

Risposte HTTP: `Content-Security-Policy` (solo risorse dello stesso sito, WebSocket verso gli
origin in `ALLOWED_ORIGINS`), `X-Content-Type-Options`, `Referrer-Policy: no-referrer`;
`index.html` con `Cache-Control: no-cache`, file in `/assets/` (nomi con hash) in cache per un
anno. nginx aggiunge `Strict-Transport-Security`.

### Client web in locale

Richiede Node 26 (LTS, vedi `web/.nvmrc`; la stessa versione è usata in CI e in Docker).

```bash
cd web
npm ci
npm run dev        # http://localhost:5173, il WebSocket /ws va in proxy al server
npm run lint       # oxlint + controllo dei tipi (tsc)
npm test           # vitest
npm run build      # produce web/dist, servita da FastAPI
```

Il proxy di Vite punta a `ws://localhost:8000`; per un'altra porta:
`WS_TARGET=ws://localhost:8010 npm run dev`. Il server va avviato con
`ALLOWED_ORIGINS=http://localhost:5173`.

Le versioni sono fissate in `web/package.json` e sono state verificate con `npm view` alla
creazione del client: React 19.3, Vite 8.4, TypeScript 7.1, vitest 5.1. Per il lint si usa
**oxlint** (predefinito nel template Vite attuale) invece di eslint, perché `typescript-eslint`
non supporta ancora TypeScript 7.

### Benchmark IA

```bash
cd server
.venv/bin/python scripts/benchmark_ai.py -n 1000
```

Colpi medi per affondare una flotta casuale (1000 partite, seed 42): livello 1 ≈ 95,
livello 2 ≈ 59, livello 3 ≈ 52, livello 4 ≈ 44. Negli scontri diretti ogni livello batte il
precedente (98%, 67%, 70%).

Con `--no-adjacent` (navi mai a contatto; i livelli 2-4 escludono l'acqua attorno alle navi
affondate), 500 partite: livello 1 ≈ 95, 2 ≈ 50, 3 ≈ 44, 4 ≈ 38; scontri diretti 100%, 69%, 76%.

## Docker

Il `docker-compose.yml` nella root serve per lo sviluppo: costruisce l'immagine dai sorgenti.
In produzione si usa `deploy/docker-compose.yml`, che scarica l'immagine pubblicata. Nessuno
dei due contiene valori legati all'ambiente: tutto viene dal `.env` (modello: `.env.example`).

Immagine multi-stage (`Dockerfile`): Node 26 compila `web/`, il runtime `python:3.12-slim`
installa le dipendenze bloccate in `server/requirements.txt` e serve API e frontend con un
solo worker uvicorn (`--ws-max-size 4096`). Il container gira come utente non root con
filesystem in sola lettura; il controllo di salute è definito nell'immagine (`HEALTHCHECK`).

Prova in locale:

```bash
cp .env.example .env    # poi nel .env: ALLOWED_ORIGINS=http://localhost:8600
docker compose up -d --build
curl http://127.0.0.1:8600/healthz                     # {"status":"ok",...}
# apri http://localhost:8600
docker compose down
```

Dopo una modifica alle dipendenze in `server/pyproject.toml`, rigenerare il lock:
`cd server && uv pip compile pyproject.toml --python-version 3.12 --python-platform x86_64-manylinux_2_28 -o requirements.txt`.

## Rilasci

Su GitHub Container Registry vengono pubblicati solo i rilasci, sempre con una versione
esplicita (niente `latest`):

- un tag git `vX.Y.Z` → immagine `ghcr.io/n1c0p/battaglia-navale:X.Y.Z`. La CI fallisce se
  `X.Y.Z` non coincide con la versione in `server/pyproject.toml` e `web/package.json`;
- le pull request e i push su `main` eseguono test e build dell'immagine senza pubblicarla.

`main` è protetto: le modifiche passano da una pull request con CI verde.

Per rilasciare: alzare la versione nei due manifest tramite pull request, poi
`git tag v0.2.0 && git push origin v0.2.0` e attendere la CI verde.

## Deploy (VPS)

Architettura: browser → `https://tuo-dominio.example` → nginx sul host →
`127.0.0.1:8600` → container. Sulla VPS **non serve il repository**: scarica solo l'immagine
rilasciata.

Sulla VPS, in una cartella dedicata (es. `~/apps/battaglia-navale/`), servono solo:

- `docker-compose.yml`: copia di [`deploy/docker-compose.yml`](deploy/docker-compose.yml);
- `.env` (mai nel repository; modello: [`.env.example`](.env.example)): il compose prende tutto
  da qui. Obbligatori: `IMAGE` e `TAG` (immagine e versione installata), `HOST_BIND` e
  `HOST_PORT` (dove il container è raggiungibile sul host; in produzione `127.0.0.1` e una
  porta libera), `ALLOWED_ORIGINS` (l'origin pubblico del sito, es.
  `https://tuo-dominio.example`). Se ne manca uno, compose e `deploy.sh` si fermano;
- `deploy.sh`: copia di [`deploy/deploy.sh`](deploy/deploy.sh); `./deploy.sh 0.2.0` scrive la
  versione nel `.env`, scarica l'immagine, riavvia il container e controlla `/healthz`.

Configurazione nginx del host: modello in
[`deploy/nginx/battaglia-navale.conf`](deploy/nginx/battaglia-navale.conf); sostituire il
segnaposto `tuo-dominio.example` (redirect HTTP→HTTPS, TLS, HSTS, proxy di `/ws` con upgrade
WebSocket e timeout di 1 h). Definisce la `map $connection_upgrade`: toglierla se esiste già
altrove.

Prerequisiti a carico dell'amministratore: record DNS verso la VPS, porte 80/443 aperte, una
porta libera sul host, nginx ≥ 1.25.1, certificato emesso prima di attivare il file nginx (es.
`certbot certonly --nginx -d tuo-dominio.example`), pacchetto GHCR pubblico (oppure
`docker login ghcr.io` sulla VPS con un token `read:packages`).

Prima installazione:

```bash
mkdir -p ~/apps/battaglia-navale && cd ~/apps/battaglia-navale
curl -fsSLO https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/deploy/docker-compose.yml
curl -fsSLO https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/deploy/deploy.sh && chmod +x deploy.sh
curl -fsSL -o .env https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/.env.example
nano .env                      # imposta ALLOWED_ORIGINS con il dominio vero
./deploy.sh 0.1.2
```

Aggiornamento o ritorno a una versione precedente (deve essere già pubblicata):

```bash
cd ~/apps/battaglia-navale
./deploy.sh 0.2.0              # oppure ./deploy.sh 0.1.2 per tornare indietro
docker image prune             # facoltativo: rimuove le immagini precedenti
```

Il riavvio del container fa perdere le partite in corso: i client tornano alla lobby con un
messaggio. Verifica finale: `curl -I http://tuo-dominio.example` (301),
`curl -s https://tuo-dominio.example/healthz` (200) e, nella scheda Rete del browser, la
connessione `wss://…/ws` in stato 101 che resta aperta durante la partita.

## Crediti

- Font [Kalam](https://fonts.google.com/specimen/Kalam) (Indian Type Foundry) e
  [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) (Braille Institute),
  entrambi sotto SIL Open Font License 1.1, inclusi tramite i pacchetti `@fontsource` e serviti
  dal container stesso (nessuna CDN esterna).
- Grafica (griglia, navi, segni, favicon) disegnata in CSS/SVG e suoni sintetizzati con Web
  Audio per questo progetto: nessun asset di terze parti.

## Licenza

Copyright (C) 2026 Nicola Palmieri.

Distribuito sotto **GNU General Public License v3.0 o successiva** (`GPL-3.0-or-later`).
Testo completo in [`LICENSE`](LICENSE).
