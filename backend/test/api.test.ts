import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { Server } from 'node:http';
import { createApp } from '../src/app';
import { ensureAdmin } from '../src/auth';
import { Simulator, TICK_MS } from '../src/sim/simulator';
import { MemoryUserStore } from '../src/users';

const source = new Simulator({ autoFaults: false, now: Date.now() });
let server: Server;
let base: string;

before(async () => {
  const users = new MemoryUserStore();
  await ensureAdmin(users, 'admin', 'a-long-admin-password');
  server = createApp({ jwtSecret: 's'.repeat(32), users, source }).listen(0);
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
});
after(() => server.close());

async function call(path: string, token?: string, method = 'GET', body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
}

const tokenFor = async (path: string, body?: unknown) => (await call(path, undefined, 'POST', body)).body.token as string;

test('guest can view but not change or export', async () => {
  const guest = await tokenFor('/auth/guest');
  assert.equal((await call('/overview')).status, 401);
  assert.equal((await call('/overview', guest)).body.sites.length, 5);
  assert.equal((await call('/kpis/catalog', guest)).body.length, 13);
  assert.equal((await call('/faults', guest, 'POST', { type: 'high_load', target: 'site-1' })).status, 403);
  assert.equal((await call('/export/alarms.csv', guest)).status, 403);
});

test('sign-up creates a user who can export and save preferences only', async () => {
  const account = { username: 'Viewer_1', password: 'password-123' };
  assert.equal((await call('/auth/signup', undefined, 'POST', { username: 'admin', password: 'password-123' })).status, 409);
  assert.equal((await call('/auth/signup', undefined, 'POST', { username: 'x', password: 'short' })).status, 400);
  assert.equal((await call('/auth/signup', undefined, 'POST', account)).status, 201);
  assert.equal((await call('/auth/login', undefined, 'POST', { ...account, password: 'wrong-password' })).status, 401);

  const user = await tokenFor('/auth/login', account);
  assert.match((await call('/export/kpis.csv?site=site-1&minutes=15', user)).body, /^"time","RRC setup success \(%\)"/);
  assert.equal((await call('/export/alarms.csv', user)).status, 200);
  assert.equal((await call('/me/preferences', user, 'PUT', { site: 'site-2', minutes: 360 })).status, 200);
  assert.deepEqual((await call('/me/preferences', user)).body, { site: 'site-2', minutes: 360 });
  assert.equal((await call('/faults', user, 'POST', { type: 'high_load', target: 'site-1' })).status, 403);
});

test('each fault changes KPIs, hardware and alarms together, and clears', async () => {
  const admin = await tokenFor('/auth/login', { username: 'admin', password: 'a-long-admin-password' });
  const cases = [
    { type: 'server_overheat', target: 'server-1', site: 'site-1', kpi: 'latency' },
    { type: 'radio_down', target: 'radio-2', site: 'site-2', kpi: 'availability' },
    { type: 'high_load', target: 'site-4', site: 'site-4', kpi: 'prb_dl' }
  ];
  for (const c of cases) {
    const value = () => source.latest().sites[c.site][c.kpi]!;
    const status = () => source.sites().find(s => s.id === c.site)!.status;
    const active = () => source.alarms().filter(a => !a.clearedAt);
    const before = value();

    const fault = await call('/faults', admin, 'POST', { type: c.type, target: c.target });
    assert.equal(fault.status, 201);
    assert.notEqual(status(), 'healthy', c.type);
    assert.ok(Math.abs(value() - before) > 5, c.type);
    assert.equal(active().length, 1);

    assert.equal((await call(`/alarms/${active()[0].id}/acknowledge`, admin, 'POST')).body.acknowledgedBy, 'admin');
    assert.equal((await call(`/faults/${fault.body.id}`, admin, 'DELETE')).status, 204);
    assert.equal(status(), 'healthy');
    assert.equal(active().length, 0);
  }
  assert.equal((await call('/faults', admin, 'POST', { type: 'radio_down', target: 'server-1' })).status, 400);
});

test('server actions change the server', async () => {
  const admin = await tokenFor('/auth/login', { username: 'admin', password: 'a-long-admin-password' });
  const act = (action: string) => call('/hardware/servers/server-2/actions', admin, 'POST', { action });
  assert.equal((await act('maintenance')).body.state, 'maintenance');
  assert.equal((await act('resume')).body.state, 'running');
  assert.equal((await act('explode')).status, 400);
});

test('automatic faults raise alarms and clear themselves', () => {
  let now = Date.now();
  // A fixed random sequence keeps this test the same on every run.
  let seed = 12345;
  const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const sim = new Simulator({ autoFaults: true, now, random });
  assert.ok(sim.alarms().some(a => a.clearedAt), 'history has past alarms');
  const seen = new Set(sim.faults().map(f => f.id));
  const first = new Set(seen);
  for (let i = 0; i < 360; i++) {
    sim.tick((now += TICK_MS));
    sim.faults().forEach(f => seen.add(f.id));
    assert.ok(sim.faults().length <= 1);
  }
  assert.ok(seen.size > first.size, 'new faults appeared');
  assert.ok(sim.alarms().filter(a => !a.clearedAt).length <= 1, 'old faults cleared');
});
