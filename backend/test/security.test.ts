import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { loadConfig } from '../src/config';
import { MemoryUserStore } from '../src/users';
import { startApi } from './helpers';

let api: Awaited<ReturnType<typeof startApi>>;
before(async () => { api = await startApi({ frontendUrls: ['https://netpulse.example.app'] }); });
after(() => api.close());

test('health answers without signing in and reports the database', async () => {
  const res = await api.call('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  const down = await startApi({}, Object.assign(new MemoryUserStore(), { ping: async () => false }));
  assert.equal((await down.call('/health')).status, 503);
  await down.close();
});

test('responses carry security headers and hide the framework', async () => {
  const res = await api.call('/health');
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(res.headers.get('strict-transport-security'));
  assert.ok(res.headers.get('content-security-policy'));
});

test('only the configured website may call the API from a browser', async () => {
  const allowed = await api.call('/health', undefined, 'GET', undefined, { Origin: 'https://netpulse.example.app' });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://netpulse.example.app');
  const other = await api.call('/health', undefined, 'GET', undefined, { Origin: 'https://evil.example' });
  assert.equal(other.headers.get('access-control-allow-origin'), null);

  const preflight = await fetch(`${api.base}/api/faults`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://netpulse.example.app', 'Access-Control-Request-Method': 'DELETE', 'Access-Control-Request-Headers': 'authorization,content-type' }
  });
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://netpulse.example.app');
  assert.match(preflight.headers.get('access-control-allow-methods') ?? '', /DELETE/);
  const csv = await api.call('/health', undefined, 'GET', undefined, { Origin: 'https://netpulse.example.app' });
  assert.match(csv.headers.get('access-control-expose-headers') ?? '', /Content-Disposition/);
});

test('tokens that are missing, forged, expired or from another secret are refused', async () => {
  assert.equal((await api.call('/overview')).status, 401);
  assert.equal((await api.call('/overview', 'not-a-token')).status, 401);
  const forged = jwt.sign({ username: 'admin', role: 'admin' }, 'x'.repeat(32));
  assert.equal((await api.call('/faults', forged)).status, 401);
  const expired = jwt.sign({ username: 'admin', role: 'admin' }, 's'.repeat(32), { expiresIn: -10 });
  assert.equal((await api.call('/faults', expired)).status, 401);
  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"username":"admin","role":"admin"}').toString('base64url')}.`;
  assert.equal((await api.call('/faults', none)).status, 401);
});

test('login is rate limited, and the error never says which part was wrong', async () => {
  const attempts = [];
  for (let i = 0; i < 12; i++) attempts.push((await api.call('/auth/login', undefined, 'POST', { username: 'nobody', password: 'wrong-password' })));
  assert.equal(attempts[0].body.message, 'Invalid username or password.');
  assert.equal(attempts[9].status, 401);
  assert.equal(attempts[10].status, 429);
});

test('sign-up is rate limited', async () => {
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await api.call('/auth/signup', undefined, 'POST', { username: 'x', password: 'short' })).status;
  assert.equal(last, 429);
});

test('unknown routes and bad bodies get a plain JSON error', async () => {
  const missing = await api.call('/nothing-here');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.message, 'Not found.');
  const bad = await fetch(`${api.base}/api/auth/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400);
});

test('configuration: no default password, secrets must be long, production needs the website address', () => {
  const ok = { JWT_SECRET: 'j'.repeat(32), ADMIN_PASSWORD: 'p'.repeat(12) };
  assert.throws(() => loadConfig({ JWT_SECRET: ok.JWT_SECRET }), /ADMIN_PASSWORD must be at least 12/);
  assert.throws(() => loadConfig({ ...ok, ADMIN_PASSWORD: 'admin' }), /ADMIN_PASSWORD/);
  assert.throws(() => loadConfig({ ADMIN_PASSWORD: ok.ADMIN_PASSWORD, JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.throws(() => loadConfig({ ...ok, NODE_ENV: 'production' }), /FRONTEND_URL is required/);
  assert.throws(() => loadConfig({ ...ok, FRONTEND_URL: 'not a url' }), /invalid address/);
  assert.throws(() => loadConfig({ ...ok, TRUST_PROXY: '-1' }), /TRUST_PROXY/);

  const config = loadConfig({ ...ok, NODE_ENV: 'production', FRONTEND_URL: 'https://netpulse.example.app/, http://localhost:8080', TRUST_PROXY: '1' });
  assert.deepEqual(config.frontendUrls, ['https://netpulse.example.app', 'http://localhost:8080']);
  assert.equal(config.production, true);
  assert.equal(config.trustProxy, 1);
  assert.equal(config.host, '127.0.0.1');
  assert.deepEqual(loadConfig(ok).frontendUrls, []);
});

test('the live stream is sent unbuffered with a heartbeat-friendly format', async () => {
  const token = await api.guest();
  const res = await fetch(`${api.base}/api/stream`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(res.headers.get('content-type'), 'text/event-stream');
  assert.equal(res.headers.get('x-accel-buffering'), 'no');
  assert.match(res.headers.get('cache-control') ?? '', /no-transform/);
  const reader = res.body!.getReader();
  const chunk = new TextDecoder().decode((await reader.read()).value);
  assert.match(chunk, /data: \{.*"label":"Demo"/s);
  await reader.cancel();
});
