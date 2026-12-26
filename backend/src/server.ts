import { geminiModel } from './agent/gemini';
import { createApp } from './app';
import { ensureAdmin } from './auth';
import { loadConfig } from './config';
import { POLL_MS, PrometheusSource } from './sim/prometheus';
import { Simulator, TICK_MS } from './sim/simulator';
import { NetworkSource } from './sim/types';
import { mongoUserStore } from './users';

async function main() {
  const config = loadConfig();

  const users = await mongoUserStore(config.mongoUrl);
  await ensureAdmin(users, config.adminUsername, config.adminPassword);

  let source: NetworkSource;
  let timer: NodeJS.Timeout;
  if (config.prometheus) {
    const live = new PrometheusSource(config.prometheus);
    await live.start();
    timer = setInterval(() => void live.refresh(), POLL_MS);
    source = live;
  } else {
    const demo = new Simulator({ autoFaults: config.autoFaults });
    timer = setInterval(() => demo.tick(), TICK_MS);
    source = demo;
  }

  const chat = config.gemini && { ask: geminiModel(config.gemini.apiKey, config.gemini.models), perDay: config.gemini.perDay };
  const server = createApp({ jwtSecret: config.jwtSecret, users, source, frontendUrls: config.frontendUrls, trustProxy: config.trustProxy, agent: config.agent, chat }).listen(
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
