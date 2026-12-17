# NetPulse 5G

A full-stack dashboard for watching the health of a 5G network.

## Why

A 5G core is made of several network functions, each producing its own counters and logs. Finding out whether the network is healthy means checking them one by one. NetPulse 5G brings them into one web dashboard.

## What works now

The backend with simulated data. Everything it returns is **demo data**.

- 5 sites, 6 servers, 5 radio units and 13 KPIs, updated every 5 seconds, with 6 hours of history
- Three faults (server overheat, radio down, high load) that change KPIs, hardware and alarms together
- Automatic faults that clear themselves
- Three roles: guest (view), user (view, save preferences, CSV download), admin (faults, acknowledge, server actions)

Next: the Angular UI, then Docker Compose, then real data from Open5GS through Prometheus and node_exporter.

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
