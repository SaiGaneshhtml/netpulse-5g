# NetPulse 5G

A full-stack dashboard for watching the health of a 5G network.

## Why

A 5G core is made of several network functions, each producing its own counters and logs. Finding out whether the network is healthy means checking them one by one. NetPulse 5G brings them into one web dashboard.

## How it helps

- Planned: one place for KPIs, faults and hardware inventory
- Sign-in with admin and viewer roles
- Planned demo mode, so it can be tried without a 5G core

## Status

Early development.

| Part | State |
|---|---|
| Angular UI | New design planned |
| Sign-in API (JWT) | Working |
| KPI, fault and inventory APIs | Not built yet |
| Demo data | Planned |
| Open5GS integration (Prometheus metrics, subscribers) | Planned |
| Docker Compose | Planned |

## Tech stack

Node.js 20, Express, TypeScript. Angular frontend planned.

## Run it

Backend:

```bash
cd backend
cp .env.example .env   # fill in JWT_SECRET and the two passwords
npm ci
npm run dev
```

Tests: `cd backend && npm test`

