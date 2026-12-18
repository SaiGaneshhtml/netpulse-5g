# NetPulse 5G

A full-stack dashboard for watching the health of a 5G network. It is being built in public, step by step.

## Why

A 5G core is made of several network functions, each producing its own counters and logs. Finding out whether the network is healthy means checking them one by one. NetPulse 5G brings them into one web dashboard.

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

## Roadmap

| Step | Goal | State |
|---|---|---|
| 1 | Backend with simulated data | Done |
| 2 | Angular app: sign-up, login, "View demo" and Overview screen | Done |
| 3 | KPIs, Alarms and Inventory screens | Done |
| 4 | Docker Compose, more tests, setup guide | Next |
| 5 | Real data from Open5GS through Prometheus and node_exporter | Planned |

## What works now

The backend and the Angular app. Everything shown is **demo data**.

- Welcome tour for new visitors (reopen with Help) and a Guide page that explains the app and every KPI
- Landing page, sign-up and login with clear errors, guest "View demo", sign out
- Overview: 5 site statuses, key KPIs with small trends, latest alarms, live updates
- KPIs: pick a KPI for a big chart with limits, switch site and time range, download CSV (signed in)
- Alarms: active and history, admins acknowledge and start demo faults
- Inventory: street map (OpenStreetMap through Leaflet, no API key needed), server CPU, memory and temperature, admin reboot and maintenance

Backend:

- 5 sites, 6 servers, 5 radio units and 13 KPIs, updated every 5 seconds, with 6 hours of history
- Three faults (server overheat, radio down, high load) that change KPIs, hardware and alarms together
- Automatic faults that clear themselves
- Three roles: guest (view), user (view, save preferences, CSV download), admin (faults, acknowledge, server actions)

History and alarms are kept in memory and reset on restart. Accounts and preferences are kept in MongoDB.

## Run it

Needs Node.js 20 and Docker.

```bash
docker run -d --name netpulse-mongo -p 127.0.0.1:27017:27017 -v netpulse-data:/data/db mongo:latest
cd backend
npm ci
npm run setup   # you choose the admin password
npm run dev
```

Tests: `npm test`

Then, in a second terminal, start the app (it proxies `/api` to port 3000):

```bash
cd frontend
npm ci
npm start   # http://localhost:4200
npm test -- --watch=false
```

## API

All paths start with `/api`. Send `Authorization: Bearer <token>` except to sign in.

| Path | Who |
|---|---|
| `POST /auth/guest`, `/auth/signup`, `/auth/login` | anyone |
| `GET /overview`, `/kpis/catalog`, `/kpis/history?site=all&minutes=60`, `/alarms?state=history`, `/hardware`, `/stream` | guest, user, admin |
| `GET`, `PUT /me/preferences`, `GET /export/kpis.csv`, `/export/alarms.csv` | user, admin |
| `POST /faults`, `DELETE /faults/:id`, `POST /alarms/:id/acknowledge`, `POST /hardware/servers/:id/actions` | admin |

## Tech stack

Node.js 20, Express, TypeScript, MongoDB.
