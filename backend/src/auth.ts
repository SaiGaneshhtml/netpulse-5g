import { NextFunction, Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';
import { hashPassword, verifyPassword } from './passwords';
import { UserStore } from './users';

export type Role = 'guest' | 'user' | 'admin';

export interface Identity {
  username: string;
  role: Role;
}

const USERNAME = /^[a-z][a-z0-9_.-]{2,31}$/;
const DEFAULT_PREFERENCES = { site: 'all', minutes: 60 };

export function identity(res: Response): Identity {
  return res.locals.identity as Identity;
}

/** Requires a valid token and, when roles are given, one of them. */
export function requireAuth(secret: string, ...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    try {
      const { username, role } = jwt.verify(token, secret, { algorithms: ['HS256'] }) as Identity;
      if (roles.length && !roles.includes(role)) {
        res.status(403).json({ message: 'Your account cannot do this.' });
        return;
      }
      res.locals.identity = { username, role };
      next();
    } catch {
      res.status(401).json({ message: 'Please sign in.' });
    }
  };
}

/** Allows each IP a limited number of requests per minute. */
export function limit(max: number) {
  const hits = new Map<string, { count: number; until: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? '';
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    let entry = hits.get(key);
    if (!entry || entry.until < now) hits.set(key, (entry = { count: 0, until: now + 60_000 }));
    if (++entry.count > max) {
      res.status(429).json({ message: 'Too many attempts. Try again in a minute.' });
      return;
    }
    next();
  };
}

export async function ensureAdmin(users: UserStore, username: string, password: string): Promise<void> {
  const existing = await users.find(username);
  await users.save({
    username,
    role: 'admin',
    passwordHash: await hashPassword(password),
    preferences: existing?.preferences ?? DEFAULT_PREFERENCES
  });
}

export function authRoutes(users: UserStore, secret: string, siteIds: () => string[]): Router {
  const router = Router();
  const session = (who: Identity) => ({ token: jwt.sign(who, secret, { expiresIn: '8h' }), user: who });
  const credentials = (body: unknown) => {
    const { username, password } = (body ?? {}) as Record<string, unknown>;
    return {
      username: typeof username === 'string' ? username.trim().toLowerCase() : '',
      password: typeof password === 'string' ? password : ''
    };
  };

  router.post('/auth/guest', limit(30), (_req, res) => {
    res.json(session({ username: 'guest', role: 'guest' }));
  });

  router.post('/auth/signup', limit(10), async (req, res) => {
    const { username, password } = credentials(req.body);
    if (!USERNAME.test(username) || username === 'guest') {
      res.status(400).json({ message: 'Username: 3 to 32 letters, numbers, dot, dash or underscore, starting with a letter.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ message: 'Password must be 8 to 128 characters.' });
      return;
    }
    const created = await users.create({
      username, role: 'user', passwordHash: await hashPassword(password), preferences: DEFAULT_PREFERENCES
    });
    if (!created) {
      res.status(409).json({ message: 'That username is taken.' });
      return;
    }
    res.status(201).json(session({ username, role: 'user' }));
  });

  router.post('/auth/login', limit(10), async (req, res) => {
    const { username, password } = credentials(req.body);
    const user = password.length <= 128 ? await users.find(username) : null;
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      res.status(401).json({ message: 'Invalid username or password.' });
      return;
    }
    res.json(session({ username: user.username, role: user.role }));
  });

  router.get('/auth/me', requireAuth(secret), (_req, res) => {
    res.json({ user: identity(res) });
  });

  router.get('/me/preferences', requireAuth(secret, 'user', 'admin'), async (_req, res) => {
    const user = await users.find(identity(res).username);
    res.json(user?.preferences ?? DEFAULT_PREFERENCES);
  });

  router.put('/me/preferences', requireAuth(secret, 'user', 'admin'), async (req, res) => {
    const { site, minutes } = req.body ?? {};
    const user = await users.find(identity(res).username);
    if (!user || !['all', ...siteIds()].includes(site) || ![15, 60, 360].includes(minutes)) {
      res.status(400).json({ message: 'Choose a valid site and a range of 15, 60 or 360 minutes.' });
      return;
    }
    await users.save({ ...user, preferences: { site, minutes } });
    res.json({ site, minutes });
  });

  return router;
}
