import { Server } from 'node:http';
import { createApp, AppOptions } from '../src/app';
import { ensureAdmin } from '../src/auth';
import { Simulator } from '../src/sim/simulator';
import { MemoryUserStore, UserStore } from '../src/users';

export const ADMIN_PASSWORD = 'a-long-admin-password';

/** Starts the API on a free port with a fresh simulator and an in-memory user store. */
export async function startApi(extra: Partial<AppOptions> = {}, users: UserStore = new MemoryUserStore()) {
  const source = new Simulator({ autoFaults: false, now: Date.now() });
  await ensureAdmin(users, 'admin', ADMIN_PASSWORD);
  const server: Server = createApp({ jwtSecret: 's'.repeat(32), users, source, ...extra }).listen(0);
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;

  async function call(path: string, token?: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('json');
    return { status: res.status, headers: res.headers, body: json ? JSON.parse(text) : text };
  }
  const login = async (username: string, password: string) => (await call('/auth/login', undefined, 'POST', { username, password })).body.token as string;

  return {
    source, base, call,
    admin: () => login('admin', ADMIN_PASSWORD),
    guest: async () => (await call('/auth/guest', undefined, 'POST')).body.token as string,
    signup: async (username: string) => (await call('/auth/signup', undefined, 'POST', { username, password: 'password-123' })).body.token as string,
    close: () => { server.closeAllConnections(); return new Promise<void>(done => server.close(() => done())); }
  };
}
