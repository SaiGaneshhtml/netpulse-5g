# NetPulse 5G

[![CI](https://github.com/SaiGaneshhtml/netpulse-5g/actions/workflows/ci.yml/badge.svg)](https://github.com/SaiGaneshhtml/netpulse-5g/actions/workflows/ci.yml)

A web dashboard for watching the health of a 5G network: KPIs, alarms and hardware in one place, updated live. It is built in public, step by step.

<a href="https://netpluse-5g-live.netlify.app/"><img src="docs/open-demo.svg" alt="Open live demo" height="52"></a>

**Live demo:** https://netpluse-5g-live.netlify.app/

## What it is

A 5G core is made of many network functions, each producing its own counters and logs. Finding out whether the network is healthy means checking them one by one. NetPulse 5G brings the important numbers together and answers two questions fast: **is the network healthy, and if not, what is wrong?**

The live demo runs on a **simulator** (5 sites, 6 servers, 5 radio units, 13 KPIs) and everything on screen is labelled **Demo**. To watch your own network, [connect a real Open5GS core](docs/OPEN5GS.md) through Prometheus.

- **Overview:** the sky tells you how the network is. Clear is healthy, clouds are a warning, and it rains when a site is down, with a storm over the tower that has the problem. The light follows your own date and time: the sun crosses by day, the moon by night in its real phase, and the whole app switches to night colours after sunset. Below it: key KPIs, eight charts of the last hour and the latest alarms.
- **KPIs:** 13 common 5G measures. Pick one for a big chart with warning and critical limits, then compare the five sites line by line. Switch site and time range (15 min, 1 h, 6 h).
- **Alarms:** active and history, with charts of when, why and where they happened. Admins acknowledge alarms and start demo faults.
- **Inventory:** equipment health, server load and temperature charts, and a street map of the sites.
- **Agent 5G chat:** an AI guide to the network on every page of the demo. It answers only questions about this network. Press "Break something for me", watch the storm start, and ask what is wrong. It reads the live numbers, names the cause, offers a fix, and opens the right page for you. Nothing changes without your yes. [How it works](docs/AGENT_CHAT.md).
- **System health (optional):** admins see whether NetPulse's own website, backend and database work, watched by [Agent 5G](https://github.com/SaiGaneshhtml/agent-5g), my AI agent that explains and fixes broken containers. [Set it up](docs/AGENT5G.md).
- **Demo faults:** one fault (server overheats, radio goes down, high load) changes KPIs, hardware and alarms together, so you can watch cause and effect.
- **New visitors:** a welcome tour, a Help button and a Guide page that explains every KPI in plain words.

## Screenshots

| | |
|---|---|
| ![Start page](docs/screenshots/landing.png) | ![Overview on a clear day](docs/screenshots/overview.png) |
| ![Charts of the last hour](docs/screenshots/charts.png) | ![A storm over the site that is down, at night](docs/screenshots/night-storm.png) |
| ![Agent 5G found the cause and asks for a yes](docs/screenshots/agent-chat.png) | ![System health for admins](docs/screenshots/system-health.png) |
| ![A KPI in detail](docs/screenshots/kpis.png) | ![Alarm charts and the fault simulator](docs/screenshots/alarms-admin.png) |

On a phone:

<img src="docs/screenshots/mobile-overview.png" alt="Overview on a phone" width="280">

## Quick start

Needs [Docker](https://docs.docker.com/get-docker/) with Compose. Nothing else.

```bash
git clone https://github.com/SaiGaneshhtml/netpulse-5g.git
cd netpulse-5g
./scripts/init-env.sh        # you choose the admin password (12+ characters)
docker compose up --build
```

Then open **http://localhost:8080**. Click **View demo** to look around without an account, or sign in as `admin` with the password you chose.

- No `init-env.sh`? Copy `.env.example` to `.env` and fill in `ADMIN_PASSWORD` and `JWT_SECRET`. There is **no default password**: compose refuses to start until you set one.
- Stop it with `docker compose down`. Accounts are kept in a Docker volume. `docker compose down -v` deletes them too.
- The site opens only on your computer. To share it on your network, set `WEB_BIND=0.0.0.0` in `.env`.
- Port 8080 busy? Set `WEB_PORT` in `.env`.

### Without Docker (for development)

Needs Node.js 20 and a MongoDB (the first command starts one in Docker).

```bash
docker run -d --name netpulse-mongo -p 127.0.0.1:27017:27017 -v netpulse-data:/data/db mongo:8
cd backend && npm ci
npm run setup      # you choose the admin password
npm run dev        # API on http://127.0.0.1:3000
```

In a second terminal:

```bash
cd frontend && npm ci
npm start          # http://localhost:4200, /api goes to port 3000
```

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Angular app] -->|"/api (HTTPS)"| W[nginx or Netlify<br/>serves the app]
  W -->|"/api"| A[Express API<br/>Node 20, TypeScript]
  B -.->|"live stream or polling<br/>(Render: direct)"| A
  A --> S[Simulator<br/>5 s ticks, faults]
  A --> M[(MongoDB<br/>accounts, preferences)]
  A -->|"or, same interface"| P[Prometheus<br/>Open5GS]
  B -->|map tiles| O[OpenStreetMap]
```

- The **simulator** is behind a `NetworkSource` interface, so the **Prometheus source** for Open5GS replaces it with one setting (`DATA_SOURCE=prometheus`). KPIs that Open5GS does not measure stay empty instead of being guessed.
- **Live updates** use server-sent events. If a proxy holds the stream back, the app falls back to asking for the overview every 5 seconds.
- **Accounts** (hashed passwords) and preferences live in MongoDB. Alarms and history live in memory and reset on restart.

## Charts

Every chart is a small Angular component drawn with SVG and CSS, with no chart library. They live in [`frontend/src/app/ui/charts`](frontend/src/app/ui/charts).

| Chart | Where | Question it answers |
|---|---|---|
| Double line | Overview | How much data is moving, down and up? |
| Triple line | Overview | Can phones reach a tower, register and start data? |
| Five lines | KPIs | How does one KPI compare across the sites? |
| Stacked area | Overview | How did the number of devices change? |
| Ring and pie | Overview, Alarms, Inventory | Where are the devices? What caused the alarms? |
| Columns, grouped and stacked | Overview, Alarms, Inventory | Which site or server is busiest? When were alarms raised? |
| Ranked bars | KPIs, Alarms | Who is highest right now? |
| Dials | Overview | How full is the radio? |
| Heat grid | Overview | Where and when was it slow? |

Point at a chart, or use the arrow keys on a line chart, to read exact values. The "Numbers" button shows most charts as a table. A site keeps its colour on every chart, and the colours were checked for colour-blind readers.

## Roles

| | Guest | User | Admin |
|---|:---:|:---:|:---:|
| View Overview, KPIs, Alarms, Inventory | yes | yes | yes |
| Create an account, save preferences | | yes | yes |
| Download KPI and alarm data as CSV | | yes | yes |
| Ask Agent 5G, start one demo fault for 4 minutes, fix with a yes | yes | yes | yes |
| Start and clear demo faults | | | yes |
| Acknowledge alarms | | | yes |
| Reboot or put a server in maintenance | | | yes |
| See the health of NetPulse's own containers | | | yes |

Guests need no sign-up ("View demo"). The admin is created from `ADMIN_USERNAME` and `ADMIN_PASSWORD`, which you set. There is no default password.

## KPIs

| KPI | Group | Unit | What it means | Limits |
|---|---|---|---|---|
| RRC setup success | Access | % | Share of phones that connect to a cell when they ask. | warning < 98.5%, critical < 97% |
| Registration success | Access | % | Share of devices that register on the 5G core. | warning < 98%, critical < 96% |
| PDU session setup success | Access | % | Share of data sessions that start correctly. | warning < 97.8%, critical < 95% |
| Handover success | Mobility | % | Share of moves between cells that keep the connection. | warning < 97%, critical < 94% |
| Downlink throughput | Traffic | Mbps | Data rate from the network to devices. | none (volume) |
| Uplink throughput | Traffic | Mbps | Data rate from devices to the network. | none (volume) |
| Active UEs | Traffic | UEs | Devices using the network now. | none (volume) |
| PDU sessions | Traffic | sessions | Open data sessions. | none (volume) |
| Downlink PRB use | Radio | % | How much of the downlink radio capacity is in use. | warning > 75%, critical > 90% |
| Uplink PRB use | Radio | % | How much of the uplink radio capacity is in use. | warning > 70%, critical > 85% |
| Latency | Quality | ms | Time a packet takes to cross the network. | warning > 20 ms, critical > 35 ms |
| Packet loss | Quality | % | Share of packets that never arrive. | warning > 0.5%, critical > 1% |
| Cell availability | Quality | % | Share of time cells are on air. | warning < 99.5%, critical < 99% |

## API

All paths start with `/api`. Send `Authorization: Bearer <token>` except to sign in and for `/api/health`.

| Path | Who |
|---|---|
| `GET /health` | anyone (used by Docker and Render) |
| `POST /auth/guest`, `/auth/signup`, `/auth/login` | anyone, rate limited |
| `GET /overview`, `/kpis/catalog`, `/kpis/history?site=all&minutes=60`, `/alarms?state=history`, `/hardware`, `/stream` | guest, user, admin |
| `GET /agent`, `POST /agent/chat`, `/agent/fix`, `/agent/break` (demo data only) | guest, user, admin, rate limited |
| `GET`, `PUT /me/preferences`, `GET /export/kpis.csv`, `/export/alarms.csv` | user, admin |
| `POST /faults`, `DELETE /faults/:id`, `POST /alarms/:id/acknowledge`, `POST /hardware/servers/:id/actions`, `GET /system` | admin |

## Settings

Every variable has an example file: [`.env.example`](.env.example) (Docker Compose), [`backend/.env.example`](backend/.env.example) (API, Render) and [`frontend/.env.example`](frontend/.env.example) (website address of the API).

## Tests

```bash
cd backend && npm test                     # 53 tests: auth and roles, faults to KPIs, hardware and alarms, CSV export, security, Open5GS data, Agent 5G and its chat
cd frontend && npm test -- --watch=false   # 116 tests: services, guards, live updates and fallback, charts, pages
```

GitHub Actions runs both on every push, builds the website, and starts the whole Docker Compose stack to check it answers ([ci.yml](.github/workflows/ci.yml)).

## Deploy

Website on Netlify, API on Render, database on MongoDB Atlas: follow [DEPLOY.md](DEPLOY.md).

## Progress

| Date | Done |
|---|---|
| 2026-12-16 | Project started: sign-in API with JWT and README |
| 2026-12-17 | Step 1: network simulator, APIs, guest, user and admin roles, automatic demo faults, CSV download, MongoDB accounts, tests |
| 2026-12-18 | Step 2: Angular app. Landing page, sign-up and login with inline errors, guest "View demo", route guards for guest, user and admin, live Overview, app shell, mobile layout |
| 2026-12-18 | Step 3: KPIs page (big chart, limit lines, 15 min / 1 h / 6 h, site picker, CSV), Alarms page (active and history, acknowledge, demo fault simulator for admins), Inventory page (server meters, admin actions) |
| 2026-12-18 | Look and feel: gradient theme, animated charts and counters, hover hints that say "click for the full graph", reduced-motion support |
| 2026-12-18 | Help for new users: welcome tour, Help button, Guide page with every KPI in plain words, "start in one minute" section on the start page |
| 2026-12-18 | Inventory map: real street map (OpenStreetMap through Leaflet) with the demo sites placed in one city. Tests: 76 frontend tests, and the automatic-fault backend test now uses a fixed random sequence |
| 2026-12-21 | Step 4: Docker Compose (website, API and MongoDB), `.env.example` files, no default admin password, GitHub Actions, 27 backend tests and 84 frontend tests |
| 2026-12-21 | Deploy prep: production mode, helmet, CORS limited to the website address, rate limits, `/api/health`, `netlify.toml`, `render.yaml`, `DEPLOY.md`, API address from the environment, live-update fallback to polling |
| 2026-12-24 | Redesign: a sky that shows the network's health, charts on every data page, sun, moon and day or night colours that follow the visitor's clock |
| 2026-12-25 | Step 5: Prometheus data source for Open5GS, alarms from real states, setup guide. Tested against a stand-in Prometheus, not yet on a running core |
| 2026-12-26 | Agent 5G watches NetPulse: System health for admins, settings file and guide. It found a real bug on its first run: on Windows the website container could not start because of line endings. Fixed |
| 2026-12-26 | Agent 5G chat on the demo network: Gemini with tools, numbers checked by code, a fix only after a yes, simple rules when the AI is not available |
| 2026-12-26 | The chat is a guide to this network only: code refuses off-topic questions, because the AI sometimes refused and then answered anyway. It can lead visitors to the right page |

## Roadmap

| Step | Goal | State |
|---|---|---|
| 1 | Backend with simulated data | Done |
| 2 | Angular app: sign-up, login, "View demo" and Overview screen | Done |
| 3 | KPIs, Alarms and Inventory screens | Done |
| 4 | Docker Compose, tests, CI, setup guide, deploy preparation | Done |
| 5 | Real data from Open5GS through Prometheus and node_exporter (radio KPIs show "Not available") | Built, next is a test on a running core |

## Credits

- Map data &copy; [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, shown with [Leaflet](https://leafletjs.com/).
- Font: [Red Hat Display](https://github.com/RedHatOfficial/RedHatFont), SIL Open Font License.
- Built with Angular, Express, MongoDB, nginx and Docker.
