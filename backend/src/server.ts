import { createApp } from './app';
import { ensureAdmin } from './auth';
import { loadConfig } from './config';
import { Simulator, TICK_MS } from './sim/simulator';
import { mongoUserStore } from './users';

async function main() {
  const config = loadConfig();
  if (config.dataSource === 'prometheus') throw new Error('The Prometheus data source is not built yet. Use DATA_SOURCE=demo.');

  const users = await mongoUserStore(config.mongoUrl);
  await ensureAdmin(users, config.adminUsername, config.adminPassword);

  const source = new Simulator({ autoFaults: config.autoFaults });
  setInterval(() => source.tick(), TICK_MS);

  createApp({ jwtSecret: config.jwtSecret, users, source }).listen(config.port, config.host, () =>
    console.log(`API listening on http://${config.host}:${config.port}`)
  );
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
