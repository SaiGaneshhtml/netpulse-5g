import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { loadConfig } from '../src/config';
import { startApi } from './helpers';

/** A small stand-in for Agent 5G. */
async function fakeAgent(answer: unknown, status = 200) {
  const asked: string[] = [];
  const server = createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const agent = { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, link: 'http://localhost:8500', app: 'NetPulse 5G' };
  return { agent, asked, close: () => new Promise(done => server.close(done)) };
}
const service = (label: string, state: string, reason = '', because: string[] = []) => ({ name: label.toLowerCase(), label, state, reason, because });
const app = (services: unknown[], extra = {}) => ({ name: 'NetPulse 5G', docker: true, checked: '2026-12-26T09:00:00+00:00', services, ...extra });

/** Starts the API next to a stand-in agent and returns what an admin sees. */
async function seenByAdmin(answer: unknown, status = 200) {
  const fake = await fakeAgent(answer, status);
  const api = await startApi({ agent: fake.agent });
  try {
    return { ...(await api.call('/system', await api.admin())), asked: fake.asked };
  } finally { await api.close(); await fake.close(); }
}

test('an admin sees every part of NetPulse, and a part that only waits is not blamed', async () => {
  const { status, body, asked } = await seenByAdmin({ apps: [app([service('Database', 'broken', 'The container has stopped (exit code 0)'), service('Backend', 'affected', 'Answered 503', ['Database']), service('Website', 'ok', 'Answered 200')])] });
  assert.equal(status, 200);
  assert.deepEqual(body.parts, [
    { name: 'Database', state: 'critical', detail: 'The container has stopped (exit code 0)' },
    { name: 'Backend', state: 'warning', detail: 'Waiting for: Database' },
    { name: 'Website', state: 'healthy', detail: 'Working' }
  ]);
  assert.equal(body.link, 'http://localhost:8500');
  assert.equal(body.problem, null);
  assert.deepEqual(asked, ['GET /api/status']); // it only reads
});

test('guests and users cannot see it', async () => {
  const api = await startApi({ agent: { url: 'http://127.0.0.1:1', link: 'http://localhost:8500', app: 'NetPulse 5G' } });
  try {
    assert.equal((await api.call('/system')).status, 401);
    assert.equal((await api.call('/system', await api.guest())).status, 403);
    assert.equal((await api.call('/system', await api.signup('sam'))).status, 403);
  } finally { await api.close(); }
});

test('without Agent 5G it is switched off, as on the live demo', async () => {
  const api = await startApi();
  try {
    assert.deepEqual((await api.call('/system', await api.admin())).body, { enabled: false, problem: null, checkedAt: null, parts: [], link: null });
  } finally { await api.close(); }
});

test('it says plainly why there is nothing to show', async () => {
  const problem = async (answer: unknown, status = 200) => (await seenByAdmin(answer, status)).body.problem as string;
  assert.match(await problem({ apps: [app([service('API', 'ok')], { name: 'Demo shop' })] }), /does not watch "NetPulse 5G" yet/);
  assert.match(await problem({ apps: [app([], { docker: false })] }), /cannot reach Docker/);
  assert.match(await problem({ apps: [app([])] }), /first check/);
  assert.match(await problem({}, 500), /not answering/);
  assert.match(await problem({ something: 'else' }), /not answering/);
});

test('the settings: off by default, and a wrong address is refused at the start', () => {
  const env = { JWT_SECRET: 's'.repeat(32), ADMIN_PASSWORD: 'a-long-admin-password' };
  assert.equal(loadConfig(env).agent, null);
  assert.deepEqual(loadConfig({ ...env, AGENT_URL: 'http://host.docker.internal:8500/' }).agent, { url: 'http://host.docker.internal:8500', link: 'http://localhost:8500', app: 'NetPulse 5G' });
  assert.throws(() => loadConfig({ ...env, AGENT_URL: 'agent' }), /AGENT_URL has an invalid address/);
  assert.throws(() => loadConfig({ ...env, AGENT_URL: 'http://a', AGENT_LINK: 'javascript:alert(1)' }), /AGENT_LINK has an invalid address/);
});
