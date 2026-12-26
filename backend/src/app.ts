import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { ChatOptions, agentRoutes } from './agent/routes';
import { authRoutes } from './auth';
import { networkRoutes } from './routes/network';
import { NetworkSource } from './sim/types';
import { AgentOptions, systemRoutes } from './system';
import { UserStore } from './users';

export interface AppOptions {
  jwtSecret: string;
  users: UserStore;
  source: NetworkSource;
  /** Web addresses allowed to call the API from a browser. Empty means same-origin only. */
  frontendUrls?: string[];
  /** How many proxies are in front of the API. */
  trustProxy?: number;
  /** Agent 5G, when it watches this NetPulse. */
  agent?: AgentOptions | null;
  /** The AI behind the chat. Without it, the chat answers with simple rules. */
  chat?: ChatOptions | null;
}

export function createApp(options: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  if (options.trustProxy) app.set('trust proxy', options.trustProxy);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  const allowed = options.frontendUrls ?? [];
  app.use(
    cors({
      // Requests without an Origin header (same-origin, curl, health checks) pass. Browsers on other sites must be listed.
      origin: (origin, done) => done(null, !origin || allowed.includes(origin)),
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      exposedHeaders: ['Content-Disposition'],
      maxAge: 600
    })
  );
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', async (_req, res) => {
    const database = options.users.ping ? await options.users.ping() : true;
    res.status(database ? 200 : 503).json({ status: database ? 'ok' : 'degraded', database: database ? 'up' : 'down', uptime: Math.round(process.uptime()) });
  });
  app.use('/api', authRoutes(options.users, options.jwtSecret, () => options.source.sites().map(s => s.id)));
  app.use('/api', networkRoutes(options.source, options.jwtSecret));
  app.use('/api', agentRoutes(options.source, options.jwtSecret, options.chat));
  app.use('/api', systemRoutes(options.agent, options.jwtSecret));
  app.use('/api', (_req, res) => res.status(404).json({ message: 'Not found.' }));
  app.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.status ?? 500;
    if (status === 500) console.error(error);
    res.status(status).json({ message: status === 500 ? 'Something went wrong.' : 'The request was not valid.' });
  });
  return app;
}
