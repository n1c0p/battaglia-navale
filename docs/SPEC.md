# Battaglia Navale online — Specifica di progetto

Documento da usare come istruzione iniziale per Claude Code. Obiettivo: realizzare una **webapp di Battaglia Navale** con partita contro il computer (IA a più livelli) e **partita online contro un avversario reale**, pubblicata su **https://battaglianavale.nicop.eu**, in esecuzione su **Docker** dietro un **nginx già attivo** sulla VPS.

Lavora per tappe (sezione 12), fai commit piccoli e frequenti, e fermati a chiedere solo per le "Decisioni aperte" (sezione 13) se non esiste un default.

---

## 1. Obiettivi e non-obiettivi

**Obiettivi**
- Giocare contro il computer con 4 livelli di difficoltà.
- Giocare online contro un'altra persona condividendo un link o un codice stanza, senza installare nulla né creare account.
- Un solo container Docker, facile da distribuire e da aggiornare (deploy manuale con `git pull && docker compose up -d --build`).
- Server autorevole: il client non può barare.

**Non-obiettivi (per ora)**
- Account utente, login, classifiche, ELO, chat, database persistente.
- Client desktop (PyQt6/Pygame). Il protocollo (sezione 6) è documentato in modo da poterne aggiungere uno in futuro senza toccare il server.
- Scalabilità multi-worker/multi-nodo.

---

## 1b. Licenza

Il progetto è **open source sotto GNU GPL v3** (`GPL-3.0-or-later`).
- File `LICENSE` nella root con il testo integrale ufficiale della GPLv3.
- Campo licenza nei manifest: `license = "GPL-3.0-or-later"` in `pyproject.toml`, `"license": "GPL-3.0-or-later"` in `web/package.json`.
- Breve intestazione di copyright con identificatore SPDX (`# SPDX-License-Identifier: GPL-3.0-or-later`) in cima ai file sorgente propri.
- Il `README.md` indica la licenza.
- Usare solo dipendenze con licenza compatibile con la GPLv3 (MIT, BSD, Apache-2.0 vanno bene). Niente codice o asset copiati da fonti con licenza incompatibile. Grafiche e suoni: solo creati ex novo o con licenza libera compatibile, con attribuzione nel README.

---

## 2. Stack tecnologico

| Parte | Scelta |
|---|---|
| Server | Python 3.12+, **FastAPI** + **uvicorn**, WebSocket nativi, **pydantic v2** per validare i messaggi |
| Logica di gioco e IA | Python puro, **senza dipendenze da FastAPI** (moduli testabili da terminale) |
| Client | **React + TypeScript + Vite**, sempre nelle **ultime versioni stabili** (vedi nota sotto). CSS semplice, niente framework UI pesanti |
| Test server | **pytest** (+ `httpx`/Starlette `TestClient` per i WebSocket) |
| Test client | **vitest** (almeno per riduttore di stato e utilità) |
| Packaging | **Dockerfile multi-stage** (build frontend con Node, runtime Python), un solo container |
| CI | GitHub Actions: lint, test, build immagine |

**Versioni del client web.** Usare le **ultime versioni stabili** di React e Vite (e dei plugin collegati, es. `@vitejs/plugin-react`, TypeScript, vitest). Non fidarsi di versioni ricordate a memoria: al momento di creare `web/` verificare le versioni correnti (`npm view react version`, `npm view vite version`, oppure `npm create vite@latest`) e fissarle in `package.json`. Scegliere una versione **Node LTS** compatibile con i requisiti dichiarati da Vite, e usare la stessa nello stage di build del Dockerfile e nella CI. Niente pacchetti deprecati. Se un'ultima versione rompe una dipendenza, segnalarlo in una nota nel README invece di tornare indietro in silenzio.

Stato **solo in memoria** (dizionario di stanze). Il server gira con **un solo worker** uvicorn: è un requisito, non una svista, perché le stanze vivono in RAM.

---

## 3. Struttura del repository

```
battaglianavale/
├── SPEC.md                      # questo file
├── LICENSE                      # testo integrale GNU GPL v3
├── README.md
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .gitignore
├── .env.example                 # solo nomi e valori di esempio, niente segreti
├── .github/workflows/ci.yml
├── deploy/                      # VERSIONATA: tutto il necessario per il rilascio
│   ├── nginx/battaglianavale.nicop.eu.conf
│   └── deploy.sh                # git pull + docker compose up -d --build + controllo /healthz
├── guide-vps/                   # SOLO LOCALE, NON versionata (vedi 11b): non creare né toccare
├── server/
│   ├── pyproject.toml           # o requirements.txt
│   ├── app/
│   │   ├── main.py              # FastAPI: /ws, /healthz, static + fallback SPA
│   │   ├── config.py            # variabili d'ambiente
│   │   ├── protocol.py          # modelli pydantic dei messaggi
│   │   ├── game.py              # Board, Ship, regole (zero dipendenze web)
│   │   ├── ai.py                # livelli 1-4
│   │   ├── rooms.py             # Room, RoomManager, token, timeout, pulizia
│   │   └── ws_handler.py        # ciclo di vita connessione, dispatch messaggi
│   ├── scripts/
│   │   └── benchmark_ai.py      # partite IA vs IA, mosse medie per livello
│   └── tests/
└── web/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── net/socket.ts        # WebSocket + riconnessione con backoff
        ├── state/               # useReducer, tipi messaggi
        ├── components/          # Board, Placement, Lobby, Game, Toast...
        └── i18n/                # it.json, en.json
```

---

## 4. Regole di gioco

- Griglia **10x10**, coordinate `r` (riga 0-9) e `c` (colonna 0-9).
- Flotta: **5, 4, 3, 3, 2** caselle (portaerei, corazzata, incrociatore, sottomarino, cacciatorpediniere).
- Le navi sono orizzontali o verticali, non escono dalla griglia, **non si sovrappongono**. Possono toccarsi (flag `ALLOW_ADJACENT_SHIPS=true`).
- Si spara a turno, **una volta per turno**. Il turno passa dopo ogni colpo (flag `EXTRA_TURN_ON_HIT=false`).
- Risultato di un colpo: `miss`, `hit`, `sunk` (con indicazione della nave affondata).
- Vince chi affonda per primo tutte le navi avversarie.
- Chi inizia è deciso **a caso dal server**.
- Colpo su cella già sparata: **errore** (`already_shot`), il turno non passa.

Le regole sono centralizzate in `game.py` e in `config.py` così da poter cambiare varianti senza toccare il resto.

---

## 5. Architettura e principio di sicurezza fondamentale

```
Browser A ──┐
            ├── wss:// ── nginx (host) ── 127.0.0.1:8600 ── container (FastAPI)
Browser B ──┘                                              ├── /ws        WebSocket
                                                           ├── /healthz   health check
                                                           └── /*         frontend statico (SPA)
```

**Il server è l'arbitro e l'unico a conoscere le board.**
- Il client invia al server la propria disposizione (`place`) e poi solo `shoot(r,c)`.
- Il server **non invia mai** all'avversario la posizione delle navi, se non a fine partita (rivelazione) o per le navi affondate.
- Il server valida tutto: fase corretta, turno corretto, posizioni legali, colpo non ripetuto.
- Nelle partite contro IA l'IA gira **sul server** (riuso di `game.py`/`ai.py`); il client non conosce le navi dell'IA.

---

## 6. Protocollo WebSocket (versione 1)

Endpoint: `GET /ws` (upgrade a WebSocket). Messaggi **JSON**, un oggetto per frame, sempre con campo `t` (tipo). Dimensione massima frame: **4 KB**. Tutti i messaggi in ingresso vanno validati con pydantic; un messaggio non valido produce `error` e non fa crollare la connessione.

### Client → Server

| `t` | Campi | Note |
|---|---|---|
| `create_room` | `nick`, `mode` (`"pvp"` \| `"ai"`), `level` (1-4, solo se `ai`) | Crea stanza e assegna token |
| `join_room` | `code`, `nick` | Entra in stanza PvP esistente |
| `resume` | `code`, `token` | Riconnessione dopo caduta di rete |
| `place` | `ships`: `[{size, r, c, horizontal}]` | Conferma la disposizione (implica "pronto") |
| `shoot` | `r`, `c` | Solo nel proprio turno |
| `rematch` | — | Richiesta rivincita (serve il sì di entrambi in PvP) |
| `leave` | — | Abbandono volontario |
| `ping` | — | Heartbeat applicativo |

### Server → Client

| `t` | Campi | Note |
|---|---|---|
| `room_joined` | `code`, `token`, `you` (`"A"`\|`"B"`), `mode`, `opponent_nick?` | Token segreto, da salvare in `localStorage` |
| `opponent_joined` | `nick` | |
| `phase` | `phase` (`"waiting"`\|`"placement"`\|`"battle"`\|`"finished"`) | |
| `placement_ok` | — | Disposizione accettata; attesa dell'avversario |
| `battle_start` | `you_first` | |
| `shot_result` | `by` (`"you"`\|`"opp"`), `r`, `c`, `result`, `sunk?`: `{size, cells}` | Per `by:"opp"` non rivela altro che l'esito |
| `turn` | `who` (`"you"`\|`"opp"`) | |
| `game_over` | `winner` (`"you"`\|`"opp"`), `reason` (`"all_sunk"`\|`"resign"`\|`"timeout"`), `opponent_ships` | Qui (e solo qui) si rivelano le navi |
| `opponent_disconnected` | `grace_s` | L'avversario ha perso la connessione |
| `opponent_reconnected` | — | |
| `state` | snapshot completo (propria board, colpi sparati e subiti, fase, turno) | Inviato dopo `resume` |
| `rematch_offered` / `rematch_start` | — | |
| `error` | `code`, `message` | Codici: `bad_message`, `room_not_found`, `room_full`, `not_your_turn`, `already_shot`, `invalid_placement`, `wrong_phase`, `rate_limited` |
| `pong` | — | |

### Ciclo tipico PvP

1. A: `create_room` → `room_joined{code}`. A condivide il link `https://battaglianavale.nicop.eu/r/CODICE`.
2. B: `join_room` → entrambi ricevono `opponent_joined` e `phase: placement`.
3. A e B: `place` → ciascuno riceve `placement_ok`; quando entrambi sono pronti: `phase: battle` + `battle_start` + `turn`.
4. Si alternano `shoot` → `shot_result` (a entrambi) → `turn`.
5. Fine: `game_over` con rivelazione delle navi.

Il codice stanza: **5 caratteri** da un alfabeto senza ambiguità (niente `0/O`, `1/I/L`), generato con `secrets`.

---

## 7. IA (solo server, `ai.py`)

Interfaccia comune: `choose() -> (r, c)` e `feedback(r, c, result)`. Quattro livelli:

1. **Facile**: cella casuale non ancora sparata.
2. **Medio**: *hunt/target*. Casuale finché non colpisce, poi spara sulle celle adiacenti; dopo il secondo colpo segue la direzione.
3. **Difficile**: hunt/target + **parità a scacchiera** in fase di caccia.
4. **Esperto**: **mappa di probabilità**. Per ogni cella conta in quanti posizionamenti validi delle navi ancora in gioco passa; i posizionamenti che coprono colpi già a segno pesano di più; spara sulla cella con il punteggio massimo (a parità, casuale).

Dettagli:
- L'IA piazza le proprie navi **a caso** (posizionamento legale).
- Pausa di **~600 ms** prima di ogni mossa IA (`asyncio.sleep`), per un ritmo naturale.
- `scripts/benchmark_ai.py` esegue N partite IA vs IA da terminale e stampa le mosse medie per vincere. Ordine di grandezza atteso: livello 1 ≈ 95, livello 2-3 ≈ 55-65, livello 4 ≈ 45-50. Un livello superiore deve risultare **misurabilmente** migliore del precedente.

---

## 8. Stanze, turni, disconnessioni (`rooms.py`)

- `RoomManager` in memoria: `dict[code, Room]`. Limite massimo di stanze (es. 500) → `room_full`/errore adeguato.
- **Token di sessione** per giocatore (`secrets.token_urlsafe`): serve per `resume` ed è l'unica credenziale. Non viene mai inviato all'altro giocatore.
- **Disconnessione**: alla caduta del WebSocket, l'avversario riceve `opponent_disconnected{grace_s}`. Finestra di grazia **60 s**: se il giocatore fa `resume` in tempo la partita prosegue; altrimenti vittoria a tavolino (`reason: "timeout"`).
- **Timeout di turno** (opzionale, configurabile, default disattivato): es. 60 s.
- **Pulizia**: task periodico che elimina le stanze finite o inattive da > 30 minuti, e le stanze `waiting` da > 15 minuti.
- Tutto lo stato di una stanza va protetto da concorrenza coerente (un lock per stanza o elaborazione sequenziale degli eventi: niente race tra due `shoot` simultanei).

---

## 9. Sicurezza e robustezza

- **Controllo `Origin`** sull'handshake WebSocket: accetta solo `https://battaglianavale.nicop.eu` (lista in `ALLOWED_ORIGINS`; in sviluppo anche `http://localhost:5173`). CORS non protegge i WebSocket, quindi il controllo va fatto a mano.
- **Rate limiting** per connessione (es. 20 messaggi/s con burst 40); oltre → `rate_limited` e chiusura dopo ripetute violazioni.
- Validazione rigorosa dei payload (pydantic), dimensione massima dei frame, nickname **1-20 caratteri**, ripulito da caratteri di controllo. Il client renderizza i nick come **testo** (mai `dangerouslySetInnerHTML`).
- Nessun dato personale: niente account, niente email. Nel browser si salvano solo `nick` e token di sessione in `localStorage`. Nessun cookie, nessun tracking.
- Log strutturati senza dati sensibili; l'IP reale arriva da `X-Forwarded-For` impostato da nginx e va usato solo per log/rate limit.
- Container eseguito come **utente non root**, filesystem root in sola lettura se possibile, nessun segreto nell'immagine.
- Heartbeat: ping applicativo ogni ~25 s dal client, per non far chiudere la connessione ai proxy inattivi.

---

## 10. Client web

- **Schermate**: Home/Lobby (nickname, "Gioca contro il computer" con scelta livello, "Crea partita online", "Entra con codice"), Piazzamento, Battaglia, Fine partita.
- **Piazzamento**: click per posizionare, tasto `R` (o pulsante) per ruotare, anteprima sotto il cursore, pulsante "Disponi a caso", "Azzera", "Pronto". Supporto touch (su mobile: pulsante Ruota).
- **Battaglia**: due griglie (la tua con le navi visibili e i colpi subiti; quella avversaria con solo colpi e mancati), indicatore di turno chiaro, elenco flotta avversaria con le navi affondate.
- **Condivisione**: pulsante "Copia link invito" (`/r/CODICE`). Aprendo il link con un nick già salvato si entra direttamente; altrimenti chiede il nick.
- **Riconnessione automatica** con backoff esponenziale (1 s, 2 s, 4 s… max 10 s) usando `resume` con il token salvato; banner "Riconnessione in corso…".
- **Responsive** (griglie che scalano su schermi stretti), **accessibile**: colpo = croce/marker, mancato = punto (non solo il colore), `aria-label` sulle celle, navigazione da tastiera della griglia nel limite del ragionevole.
- **i18n**: italiano (default) e inglese, scelta da lingua del browser + selettore.
- Suoni opzionali (colpo, affondamento, vittoria) con interruttore mute, **disattivati di default**.
- Il frontend è servito dallo stesso container; il server restituisce `index.html` per le rotte `/r/*` (fallback SPA).

---

## 11. Docker e deploy

### Dockerfile (multi-stage, indicativo)

1. Stage `web-build` (immagine Node **LTS** corrente, stessa versione della CI): `npm ci && npm run build` → `web/dist`.
2. Stage runtime (`python:3.12-slim`): installa le dipendenze del server, copia `server/app` e `web/dist` (servito da FastAPI con `StaticFiles`), utente non root, `EXPOSE 8000`, comando `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`.

### docker-compose.yml (indicativo)

```yaml
services:
  app:
    build: .
    container_name: battaglianavale
    restart: unless-stopped
    ports:
      - "127.0.0.1:8600:8000"   # porta host scelta: 8600
    environment:
      - ALLOWED_ORIGINS=https://battaglianavale.nicop.eu
      - LOG_LEVEL=info
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request;urllib.request.urlopen('http://localhost:8000/healthz')"]
      interval: 30s
      timeout: 5s
      retries: 3
```

La porta è esposta **solo su 127.0.0.1**: l'unico ingresso pubblico è nginx.

### nginx (`deploy/nginx/battaglianavale.nicop.eu.conf`)

nginx è **già attivo sul host** della VPS (installato sul sistema, non in Docker) con altri siti: va fornito solo il file di configurazione del nuovo host, da adattare alla convenzione esistente (`sites-available`/`conf.d`). Non toccare la configurazione degli altri siti. Indicativo:

```nginx
# Se non già definito altrove nel contesto http {}, aggiungere:
# map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    listen 80;
    listen [::]:80;
    server_name battaglianavale.nicop.eu;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name battaglianavale.nicop.eu;

    # Certificato: stesso metodo già usato per gli altri siti (es. certbot)
    ssl_certificate     /etc/letsencrypt/live/battaglianavale.nicop.eu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/battaglianavale.nicop.eu/privkey.pem;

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

Prerequisiti esterni (a carico dell'utente, non di Claude Code): record DNS `A` (e `AAAA` se usato) di `battaglianavale.nicop.eu` verso la VPS; emissione del certificato TLS; verifica della porta host libera; `nginx -t && nginx -s reload`.

### Aggiornamento

Sulla VPS: `git pull && docker compose up -d --build`. Opzionale in seguito: pubblicare l'immagine su GHCR dalla CI e fare `docker compose pull`. Il riavvio del container azzera le partite in corso (accettato): il client deve mostrare un messaggio chiaro quando la stanza non esiste più.

### CI (`.github/workflows/ci.yml`)

Su push e pull request: installa dipendenze, lint (ruff per Python, eslint/tsc per il client), `pytest`, `vitest`, build dell'immagine Docker.

---

## 11b. Repository GitHub e gestione segreti

- Repo: **https://github.com/n1c0p/battaglia-navale** (`git@github.com:n1c0p/battaglia-navale.git`). Esiste già ed è vuoto (nessun commit, nessun `README`/`LICENSE`/`.gitignore` generato da GitHub). Claude Code parte dalla clonazione (o da `git init` + `git remote add origin`) e crea il primo commit. Branch principale: `main`.
- Commit piccoli e frequenti, uno per tappa o sotto-tappa, messaggi chiari (es. `feat:`, `fix:`, `docs:`, `chore:`).
- **`.gitignore` obbligatorio dal primo commit**, almeno:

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

# Segreti e ambiente locale
.env
.env.*
!.env.example

# Editor / OS
.vscode/
.idea/
.DS_Store

# Guide locali per la VPS: non versionate
guide-vps/

# Varie
*.log
coverage/
```

- **Due cartelle diverse, non confonderle.**
  - `deploy/` è **versionata** e contiene il necessario per il rilascio: la configurazione nginx (`deploy/nginx/battaglianavale.nicop.eu.conf`, senza segreti) e `deploy/deploy.sh`, script minimo che esegue `git pull`, `docker compose up -d --build` e verifica `http://127.0.0.1:8600/healthz` (esce con errore se non risponde 200). Non è inclusa nell'immagine Docker (`.dockerignore`).
  - `guide-vps/` **non è versionata**: contiene la guida di deploy scritta a mano dall'utente (`DEPLOY-VPS.md`). È in `.gitignore` e `.dockerignore` fin dal primo commit. **Non creare, modificare, spostare né committare nulla in `guide-vps/`** e non farvi riferimento da codice, CI o Docker.
- **Nessun segreto nel codice né nel repo**: niente password, token, chiavi private, certificati. Configurazione solo via variabili d'ambiente. `.env.example` elenca i nomi delle variabili (es. `ALLOWED_ORIGINS`, `LOG_LEVEL`) con valori d'esempio innocui. Il vero `.env`, se serve, vive solo sulla VPS e non è tracciato.
- `.dockerignore` coerente: esclude `.git`, `node_modules`, `.venv`, `__pycache__`, `.env*`, `web/dist`, `deploy`, `guide-vps`.
- **Deploy manuale** sulla VPS, documentato nel `README.md`:

```bash
git pull
docker compose up -d --build
docker compose logs -f --tail=100 app   # verifica
```

  Nessuna pipeline di deploy automatica per ora: la CI (sezione 11) fa solo lint, test e build dell'immagine. Il deploy automatico, o l'immagine su GHCR, restano evoluzioni future.

---

## 12. Piano di lavoro (tappe)

1. **Scheletro repo** (repo GitHub vuoto): collegamento a `origin`, `.gitignore` (sezione 11b, con `guide-vps/`), `.env.example`, `LICENSE` (testo ufficiale GPLv3), `README.md` con istruzioni di deploy manuale, struttura cartelle, tooling base, CI minima. Primo commit su `main`.
2. **`game.py`** + test unitari: `Board`, piazzamento (validazione, casuale), `shoot`, fine partita, regole configurabili.
3. **`ai.py`** livelli 1-4 + `benchmark_ai.py`: dimostra con i numeri che i livelli sono ordinati per forza.
4. **Protocollo** (`protocol.py`) e **server WebSocket**: modalità vs IA prima, poi stanze PvP, token, `resume`, timeout, pulizia, rate limit, controllo Origin. Test di integrazione con due client simulati.
5. **Client web**: lobby → piazzamento → battaglia → fine; prima contro IA, poi PvP con link di invito; riconnessione; i18n; responsive.
6. **Docker**: Dockerfile multi-stage, compose, healthcheck, prova in locale con `docker compose up`.
7. **Deploy**: file nginx e `deploy/deploy.sh` in `deploy/`, istruzioni nel README, verifica `wss://`, test reale tra due dispositivi.
8. **Rifinitura**: rivincita, suoni, accessibilità, messaggi d'errore, documentazione.

Dopo ogni tappa: test verdi, commit, breve nota nel README se cambia qualcosa per l'utente.

---

## 13. Decisioni aperte (con default)

| Tema | Default adottato |
|---|---|
| Turno dopo un colpo a segno | Passa sempre (`EXTRA_TURN_ON_HIT=false`) |
| Navi adiacenti | Permesse |
| Timeout di turno | Disattivato |
| Rivincita | Sì, con consenso di entrambi |
| Repo GitHub | `n1c0p/battaglia-navale`, già creato e vuoto; Claude Code esegue il primo commit su `main` |
| Licenza del repo | **GPLv3**, progetto open source. Identificatore SPDX: `GPL-3.0-or-later` |
| Nginx | **Confermato: gira direttamente sul host** (non in container). Proxy verso `127.0.0.1:8600`, porta pubblicata solo su loopback |

## 14. Criteri di accettazione

- `docker compose up --build` avvia l'app; `GET /healthz` risponde 200.
- Partita completa contro l'IA a ciascun livello, dall'inizio alla fine, senza errori.
- Due browser su dispositivi diversi giocano una partita completa tramite link di invito su `https://battaglianavale.nicop.eu`.
- Un client che prova a sparare fuori turno, due volte sulla stessa cella, o con payload malformato riceve un errore e la partita non si corrompe.
- Chiudere e riaprire la scheda a metà partita permette di riprendere la stessa partita (`resume`).
- Ispezionando il traffico WebSocket, **non è possibile ricavare** la posizione delle navi avversarie prima della fine.
- I test (`pytest`, `vitest`) passano in CI; il benchmark mostra livelli di IA in ordine di forza crescente.
