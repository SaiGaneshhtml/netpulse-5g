# Watch NetPulse with Agent 5G

[Agent 5G](https://github.com/SaiGaneshhtml/agent-5g) is a separate app that watches containers. When a part of NetPulse stops, it finds the cause, explains it in plain words with proof from the logs, and offers a fix. It changes nothing without your yes.

The two apps stay separate. NetPulse only **reads** the health from Agent 5G and shows it to admins on the Inventory page. Causes, logs and fixes stay in Agent 5G, behind its own password.

```mermaid
flowchart LR
  A[Agent 5G] -->|checks containers and logs| D[Docker:<br/>website, backend, MongoDB]
  B[NetPulse backend] -->|GET /api/status, read only| A
  P[Admin, Inventory page] -->|GET /api/system| B
  P -.->|link: cause and fix| A
```

![System health on the Inventory page: the database has stopped](screenshots/system-health.png)

## Set it up

You need NetPulse running with Docker Compose, and Agent 5G next to it on the same computer (see its README).

1. Tell Agent 5G about NetPulse. From the NetPulse folder, with Agent 5G in the folder next to it:

   ```bash
   cp agent-5g/netpulse-5g.yaml ../agent-5g/apps/
   cp agent-5g/netpulse.md ../agent-5g/guides/
   ```

   Then, in the Agent 5G folder: `docker compose restart agent`.

2. Show the health in NetPulse. Add this line to NetPulse's `.env`, then run `docker compose up -d`:

   ```
   AGENT_URL=http://host.docker.internal:8500
   ```

3. Sign in to NetPulse as admin and open **Inventory**. "System health" is at the top.

Try it: `docker compose stop mongo`. After about 25 seconds the panel shows the database as critical. About a minute later, when the backend's own health check notices too, the backend shows as waiting for the database. Open Agent 5G to read why, and press "Fix it for me".

## Good to know

- **It is off unless you set `AGENT_URL`.** The live demo on Netlify and Render has no Docker to watch, so the panel is hidden there.
- If the website or the backend itself is down, NetPulse cannot show the panel. Open Agent 5G directly at http://localhost:8500.
- The simulated servers and radios on the Inventory page are demo data. "System health" is about the real containers.
- The project name must be `netpulse-5g`, which is the normal name when the folder is called that. Otherwise change `project` in the settings file. If you changed `WEB_PORT`, change the address there too.
- On Linux, Agent 5G listens only on 127.0.0.1, which a container cannot reach. The panel then says that Agent 5G is not answering.
