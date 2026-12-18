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

### Benchmark IA

```bash
cd server
.venv/bin/python scripts/benchmark_ai.py -n 1000
```

Mosse medie per affondare una flotta casuale (1000 partite, seed 42): livello 1 ≈ 95,
livello 2 ≈ 59, livello 3 ≈ 52, livello 4 ≈ 44. Negli scontri diretti ogni livello batte
il precedente (98%, 67%, 70%).

## Deploy manuale (VPS)

Sulla VPS, nella cartella del repository:

```bash
git pull
docker compose up -d --build
docker compose logs -f --tail=100 app   # verifica
```

Il container ascolta solo su `127.0.0.1:8600`; l'ingresso pubblico è nginx sul host.
Configurazione via variabili d'ambiente (vedi `.env.example`), nessun segreto nel repo.

## Licenza

Copyright (C) 2026 Nicola Palmieri.

Distribuito sotto **GNU General Public License v3.0 o successiva** (`GPL-3.0-or-later`).
Testo completo in [`LICENSE`](LICENSE).
