import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app';

test('login and protected route', async () => {
  const server = createApp({ jwtSecret: 's'.repeat(32), adminPassword: 'a-pass', viewerPassword: 'v-pass' }).listen(0);
  const base = `http://localhost:${(server.address() as { port: number }).port}/api/auth`;
  const login = (username: string, password: string) =>
    fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });

  try {
    assert.equal((await login('admin', 'wrong')).status, 401);
    assert.equal((await login('__proto__', 'x')).status, 401);
    assert.equal((await fetch(`${base}/me`)).status, 401);

    const res = await login('admin', 'a-pass');
    assert.equal(res.status, 200);
    const { token } = (await res.json()) as { token: string };
    const me = await fetch(`${base}/me`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(me.status, 200);
  } finally {
    server.close();
  }
});
