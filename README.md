# Battaglia Navale online

Webapp di Battaglia Navale: partita contro il computer (IA a 4 livelli) e partita online
contro un'altra persona tramite link o codice stanza. Server FastAPI autorevole, client
React + Vite, un solo container Docker dietro nginx.

Specifica completa: [`docs/SPEC.md`](docs/SPEC.md).

## Struttura

- `server/` — FastAPI, logica di gioco (`game.py`) e IA (`ai.py`) in Python puro, test pytest.
- `web/` — client React + TypeScript + Vite.
- `deploy/` — configurazione nginx e script di deploy.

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

Endpoint: `GET /healthz`, WebSocket `GET /ws` (protocollo v1, `docs/SPEC.md` §6). Il server
deve girare con **un solo worker**: le stanze vivono in RAM. Variabili d'ambiente in
`.env.example`.

Note sul protocollo oltre la spec:
- `create_room` accetta `adjacent` (bool, facoltativo): se le navi possono toccarsi in quella
  stanza. Se manca vale `ALLOW_ADJACENT_SHIPS`. `room_joined` e `state` lo riportano.
- `room_joined` contiene anche `level` (null in PvP).
- `opponent_left` (server → client): a partita finita l'avversario è uscito o ha perso la
  connessione, quindi la rivincita non è possibile; se rientra arriva `opponent_reconnected`.
  Una `rematch` verso un avversario assente riceve `error` `wrong_phase`.
- `state` (dopo `resume`) contiene: `code`, `you`, `mode`, `level`, `phase`, `nick`,
  `opponent_nick`, `opponent_connected`, `placed`, `my_ships`, `shots_received`,
  `shots_fired`, `opponent_sunk` (`[{size, cells}]`), `turn`, `rematch_offered`,
  `rematch_sent` e,
  a partita finita, `game_over` (stesso contenuto del messaggio omonimo).
- Una connessione sostituita da un `resume` su un'altra scheda viene chiusa con codice 4000.
- Origin non ammesso: handshake rifiutato (403 / close 1008). Rate limit superato
  ripetutamente: chiusura 1008.

Risposte HTTP: `Content-Security-Policy` (solo risorse dello stesso sito, WebSocket verso gli
origin in `ALLOWED_ORIGINS`), `X-Content-Type-Options`, `Referrer-Policy: no-referrer`;
`index.html` con `Cache-Control: no-cache`, file in `/assets/` (nome con hash) in cache per un
anno. nginx aggiunge `Strict-Transport-Security`.

### Client web in locale

Richiede Node 26 (LTS, vedi `web/.nvmrc`, stessa versione in CI e Docker).

```bash
cd web
npm ci
npm run dev        # http://localhost:5173, il WebSocket /ws va in proxy al server
npm run lint       # oxlint + controllo tipi (tsc)
npm test           # vitest
npm run build      # produce web/dist, servita da FastAPI
```

Il proxy di Vite punta a `ws://localhost:8000`; per un'altra porta: `WS_TARGET=ws://localhost:8010 npm run dev`.
Il server va avviato con `ALLOWED_ORIGINS=http://localhost:5173`.

Versioni fissate in `web/package.json`, verificate con `npm view` alla creazione: React 19.3,
Vite 8.4, TypeScript 7.1, vitest 5.1. Nota: per il lint si usa **oxlint** (default del
template Vite attuale) invece di eslint, perché `typescript-eslint` non supporta ancora
TypeScript 7.

### Benchmark IA

```bash
cd server
.venv/bin/python scripts/benchmark_ai.py -n 1000
```

Mosse medie per affondare una flotta casuale (1000 partite, seed 42): livello 1 ≈ 95,
livello 2 ≈ 59, livello 3 ≈ 52, livello 4 ≈ 44. Negli scontri diretti ogni livello batte
il precedente (98%, 67%, 70%).

Con `--no-adjacent` (navi mai a contatto; i livelli 2-4 escludono l'acqua attorno alle navi
affondate), 500 partite: livello 1 ≈ 95, 2 ≈ 50, 3 ≈ 44, 4 ≈ 38; scontri diretti 100%, 69%, 76%.

## Docker

Il `docker-compose.yml` nella root serve per lo sviluppo: costruisce l'immagine dai sorgenti.
In produzione si usa `deploy/docker-compose.yml`, che scarica l'immagine pubblicata.

Immagine multi-stage (`Dockerfile`): Node 26 compila `web/`, il runtime `python:3.12-slim`
installa le dipendenze bloccate in `server/requirements.txt` e serve API e frontend con un
solo worker uvicorn (`--ws-max-size 4096`). Il container gira come utente non root con
filesystem in sola lettura.

Prova in locale:

```bash
cp .env.example .env    # poi in .env: ALLOWED_ORIGINS=http://localhost:8600
docker compose up -d --build
curl http://127.0.0.1:8600/healthz                     # {"status":"ok",...}
# apri http://localhost:8600
docker compose down
```

Dopo una modifica alle dipendenze in `server/pyproject.toml` rigenerare il lock:
`cd server && uv pip compile pyproject.toml --python-version 3.12 --python-platform x86_64-manylinux_2_28 -o requirements.txt`.

## Deploy manuale (VPS)

Architettura: browser → `https://tuo-dominio.example` → nginx sul host → `127.0.0.1:8600`
→ container. Sulla VPS **non serve il repository**: la CI pubblica l'immagine su GitHub
Container Registry e la VPS scarica sempre una **versione esplicita** (niente `latest`):

- solo i rilasci vengono pubblicati: tag git `vX.Y.Z` → immagine
  `ghcr.io/n1c0p/battaglia-navale:X.Y.Z`. La CI fallisce se `X.Y.Z` non coincide con la versione
  in `server/pyproject.toml` e `web/package.json`;
- i push su `main` e le pull request eseguono test e build dell'immagine, senza pubblicarla.

Per rilasciare: aggiornare la versione nei due manifest, commit, poi
`git tag v0.2.0 && git push origin v0.2.0` e attendere la CI verde.

Sulla VPS, in una cartella dedicata (es. `~/apps/battaglia-navale/`), servono solo:

- `docker-compose.yml`: copia di [`deploy/docker-compose.yml`](deploy/docker-compose.yml);
- `.env` (mai nel repo, modello in [`.env.example`](.env.example)): il compose non contiene
  valori legati all'ambiente e prende tutto da qui. Obbligatori: `IMAGE` e `TAG` (immagine e
  versione installata), `HOST_BIND` e `HOST_PORT` (dove il container è raggiungibile sul host,
  in produzione `127.0.0.1` e una porta libera), `ALLOWED_ORIGINS` (l'origin pubblico del sito,
  es. `https://tuo-dominio.example`). Se ne manca uno, compose e `deploy.sh` si fermano;
- `deploy.sh`: copia di [`deploy/deploy.sh`](deploy/deploy.sh); `./deploy.sh 0.2.0` scrive la
  versione nel `.env`, scarica l'immagine, riavvia e controlla `/healthz`.

Configurazione nginx del host: modello in [`deploy/nginx/battaglia-navale.conf`](deploy/nginx/battaglia-navale.conf),
da adattare sostituendo il segnaposto `tuo-dominio.example` (redirect HTTP→HTTPS, TLS, HSTS, proxy di `/ws` con upgrade WebSocket e timeout 1 h). Definisce
la `map $connection_upgrade`: se esiste già altrove, toglierla.

Prerequisiti a carico dell'amministratore: record DNS verso la VPS, porte 80/443 aperte, porta
8600 libera, nginx ≥ 1.25.1, certificato emesso (es. `certbot certonly --nginx -d
tuo-dominio.example`) prima di attivare il file nginx, pacchetto GHCR pubblico (oppure
`docker login ghcr.io` sulla VPS con un token `read:packages`).

Il controllo di salute è nell'immagine (`HEALTHCHECK` nel `Dockerfile`), non nel compose.

Prima installazione:

```bash
mkdir -p ~/apps/battaglia-navale && cd ~/apps/battaglia-navale
curl -fsSLO https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/deploy/docker-compose.yml
curl -fsSLO https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/deploy/deploy.sh && chmod +x deploy.sh
curl -fsSL -o .env https://raw.githubusercontent.com/n1c0p/battaglia-navale/main/.env.example
nano .env                      # imposta ALLOWED_ORIGINS con il dominio vero
./deploy.sh 0.1.0
```

Aggiornamento o ritorno a una versione precedente (la versione deve essere già pubblicata):

```bash
cd ~/apps/battaglia-navale
./deploy.sh 0.2.0              # oppure ./deploy.sh 0.1.0 per tornare indietro
docker image prune             # facoltativo: rimuove le immagini precedenti
```

Il riavvio del container azzera le partite in corso: i client tornano alla lobby con un
messaggio. Verifica finale: `curl -I http://tuo-dominio.example` (301),
`curl -s https://tuo-dominio.example/healthz` (200) e, nella scheda Rete del browser,
la connessione `wss://…/ws` in stato 101 che resta aperta durante la partita.

## Come si gioca

- **Regola**: in lobby scegli se le navi possono toccarsi (default sì). Vale per la partita
  che crei, anche online; chi entra con il link vede la regola nel piazzamento e in battaglia.
- **Come leggere la partita**: il pulsante sotto il turno apre una finestra con la legenda dei
  segni (acqua, colpita, affondata, ultimo colpo, acqua sicura) e le regole della stanza.
- **Contro il computer**: scegli il livello (Facile, Medio, Difficile, Esperto) e premi Gioca.
- **Contro un amico**: "Crea partita online" e manda il link `/r/CODICE` (o il codice).
- Piazzamento con mouse, tocco o tastiera (frecce + Invio, R per ruotare), oppure "Disponi a caso".
- A fine partita: Rivincita (in PvP serve il sì di entrambi) o Torna alla lobby.
- Se la connessione cade, il client si ricollega da solo e riprende la partita; ricaricare la
  pagina fa lo stesso. L'avversario ha 60 secondi per rientrare, poi la partita è persa a tavolino.
- Suoni (colpo, affondamento, vittoria) sintetizzati nel browser, disattivati di default.
- Nel browser si salvano solo nickname e token di sessione: lingua e suoni valgono per la visita.

## Crediti

- Font [Kalam](https://fonts.google.com/specimen/Kalam) (Indian Type Foundry) e
  [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) (Braille Institute),
  entrambi sotto SIL Open Font License 1.1, inclusi tramite i pacchetti `@fontsource` e serviti
  dal container stesso (nessuna CDN esterna).
- Grafica (griglia, navi, segni, favicon) disegnata in CSS/SVG e suoni sintetizzati con
  Web Audio per questo progetto: nessun asset di terze parti.

## Licenza

Copyright (C) 2026 Nicola Palmieri.

Distribuito sotto **GNU General Public License v3.0 o successiva** (`GPL-3.0-or-later`).
Testo completo in [`LICENSE`](LICENSE).
