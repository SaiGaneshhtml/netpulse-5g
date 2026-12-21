# NetPulse 5G

[![CI](https://github.com/SaiGaneshhtml/netpulse-5g/actions/workflows/ci.yml/badge.svg)](https://github.com/SaiGaneshhtml/netpulse-5g/actions/workflows/ci.yml)

A web dashboard for watching the health of a 5G network: KPIs, alarms and hardware in one place, updated live. It is built in public, step by step.

**Live demo:** https://netpluse-5g-live.netlify.app/

## What it is

A 5G core is made of many network functions, each producing its own counters and logs. Finding out whether the network is healthy means checking them one by one. NetPulse 5G brings the important numbers together and answers two questions fast: **is the network healthy, and if not, what is wrong?**

Today it runs on a **simulator** (5 sites, 6 servers, 5 radio units, 13 KPIs). Everything on screen is labelled **Demo**. Real data from Open5GS is planned for step 5.

- **Overview:** one banner says if the network is fine. Site cards, key KPIs with small trends, and the latest alarms. Click any tile to open its full graph.
- **KPIs:** 13 common 5G measures. Pick one for a big chart with warning and critical limits. Switch site and time range (15 min, 1 h, 6 h).
- **Alarms:** active and history, with counts. Admins acknowledge alarms and start demo faults.
- **Inventory:** a street map of the sites, with each server's CPU, memory and temperature.
- **Demo faults:** one fault (server overheats, radio goes down, high load) changes KPIs, hardware and alarms together, so you can watch cause and effect.
- **New visitors:** a welcome tour, a Help button and a Guide page that explains every KPI in plain words.

## Screenshots

| | |
|---|---|
| ![Start page](docs/screenshots/landing.png) | ![Overview with two faults](docs/screenshots/overview.png) |
| ![A KPI in detail](docs/screenshots/kpis.png) | ![Alarms and the fault simulator](docs/screenshots/alarms-admin.png) |
| ![Street map and servers](docs/screenshots/inventory.png) | ![Welcome tour](docs/screenshots/tour.png) |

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
  S -.->|"step 5: same interface"| P[Prometheus<br/>Open5GS]
  B -->|map tiles| O[OpenStreetMap]
```

- The **simulator** is behind a `NetworkSource` interface, so a Prometheus source for Open5GS can replace it without changing the API or the screens.
- **Live updates** use server-sent events. If a proxy holds the stream back, the app falls back to asking for the overview every 5 seconds.
- **Accounts** (hashed passwords) and preferences live in MongoDB. Alarms and history live in memory and reset on restart.

## Roles

| | Guest | User | Admin |
|---|:---:|:---:|:---:|
| View Overview, KPIs, Alarms, Inventory | yes | yes | yes |
| Create an account, save preferences | | yes | yes |
| Download KPI and alarm data as CSV | | yes | yes |
| Start and clear demo faults | | | yes |
| Acknowledge alarms | | | yes |
| Reboot or put a server in maintenance | | | yes |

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
| `GET`, `PUT /me/preferences`, `GET /export/kpis.csv`, `/export/alarms.csv` | user, admin |
| `POST /faults`, `DELETE /faults/:id`, `POST /alarms/:id/acknowledge`, `POST /hardware/servers/:id/actions` | admin |

## Settings

Every variable has an example file: [`.env.example`](.env.example) (Docker Compose), [`backend/.env.example`](backend/.env.example) (API, Render) and [`frontend/.env.example`](frontend/.env.example) (website address of the API).

## Tests

```bash
cd backend && npm test                     # 27 tests: auth and roles, faults to KPIs, hardware and alarms, CSV export, security
cd frontend && npm test -- --watch=false   # 84 tests: services, guards, live updates and fallback, pages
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

## Roadmap

| Step | Goal | State |
|---|---|---|
| 1 | Backend with simulated data | Done |
| 2 | Angular app: sign-up, login, "View demo" and Overview screen | Done |
| 3 | KPIs, Alarms and Inventory screens | Done |
| 4 | Docker Compose, tests, CI, setup guide, deploy preparation | Done |
| 5 | Real data from Open5GS through Prometheus and node_exporter (radio KPIs will show "Not available") | Next |

## Credits

- Map data &copy; [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, shown with [Leaflet](https://leafletjs.com/).
- Built with Angular, Express, MongoDB, nginx and Docker.
