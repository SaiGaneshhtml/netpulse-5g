import express, { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { timingSafeEqual, createHash } from 'node:crypto';

export interface Config {
  jwtSecret: string;
  adminPassword: string;
  viewerPassword: string;
}

export type Role = 'system_admin' | 'operator';

const digest = (s: string) => createHash('sha256').update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export function createApp(config: Config) {
  const users: Record<string, { password: string; role: Role; name: string }> = {
    admin: { password: config.adminPassword, role: 'system_admin', name: 'Administrator' },
    viewer: { password: config.viewerPassword, role: 'operator', name: 'Viewer' }
  };

  const app = express();
  app.use(express.json({ limit: '10kb' }));

  // At most 10 failed logins per IP per minute.
  const failures = new Map<string, { count: number; until: number }>();

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip ?? '';
    const now = Date.now();
    let entry = failures.get(ip);
    if (!entry || entry.until < now) entry = { count: 0, until: now + 60_000 };
    if (entry.count >= 10) return res.status(429).json({ message: 'Too many attempts. Try again in a minute.' });

    const { username, password } = req.body ?? {};
    const key = typeof username === 'string' ? username.trim().toLowerCase() : '';
    const user = Object.prototype.hasOwnProperty.call(users, key) ? users[key] : undefined;

    if (!user || typeof password !== 'string' || !same(password, user.password)) {
      failures.set(ip, { ...entry, count: entry.count + 1 });
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    const profile = { username: key, name: user.name, role: user.role };
    const token = jwt.sign(profile, config.jwtSecret, { expiresIn: '8h' });
    res.json({ token, user: profile });
  });

  app.get('/api/auth/me', requireAuth(config.jwtSecret), (_req, res) => {
    res.json({ user: res.locals.user });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}

export function requireAuth(secret: string, role?: Role) {
  return (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    try {
      const user = jwt.verify(token, secret, { algorithms: ['HS256'] }) as { role: Role };
      if (role && user.role !== role) return res.status(403).json({ message: 'Not allowed.' });
      res.locals.user = user;
      next();
    } catch {
      res.status(401).json({ message: 'Please sign in.' });
    }
  };
}
