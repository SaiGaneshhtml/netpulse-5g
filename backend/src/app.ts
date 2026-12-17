import express, { NextFunction, Request, Response } from 'express';
import { authRoutes } from './auth';
import { networkRoutes } from './routes/network';
import { NetworkSource } from './sim/types';
import { UserStore } from './users';

export function createApp(options: { jwtSecret: string; users: UserStore; source: NetworkSource }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api', authRoutes(options.users, options.jwtSecret, () => options.source.sites().map(s => s.id)));
  app.use('/api', networkRoutes(options.source, options.jwtSecret));
  app.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.status ?? 500;
    if (status === 500) console.error(error);
    res.status(status).json({ message: status === 500 ? 'Something went wrong.' : 'The request was not valid.' });
  });
  return app;
}
