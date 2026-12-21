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
  const timer = setInterval(() => source.tick(), TICK_MS);

  const server = createApp({ jwtSecret: config.jwtSecret, users, source, frontendUrls: config.frontendUrls, trustProxy: config.trustProxy }).listen(
    config.port,
    config.host,
    () => console.log(`API listening on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'})`)
  );

  // Docker and Render send SIGTERM when they stop or replace the app. Close live streams so it exits at once.
  const stop = () => {
    clearInterval(timer);
    server.close(() => void users.close().finally(() => process.exit(0)));
    server.closeAllConnections();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
