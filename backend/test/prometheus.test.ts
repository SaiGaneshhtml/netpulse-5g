import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { loadConfig } from '../src/config';
import { KPI_QUERIES, PrometheusSource } from '../src/sim/prometheus';
import { startApi } from './helpers';

type Answer = { metric: Record<string, string>; value: string }[];

/** A small stand-in for Prometheus. Each test changes `answers` to describe the network. */
async function fakePrometheus() {
  const answers = new Map<string, Answer>();
  const state = { down: false };
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://x');
    if (state.down) { res.writeHead(503).end(); return; }
    const now = Math.floor(Date.now() / 1000);
    const list = answers.get(url.searchParams.get('query')!) ?? [];
    const result = url.pathname.endsWith('query_range')
      ? list.map(s => ({ metric: s.metric, values: [[now - 120, s.value], [now - 60, s.value]] }))
      : list.map(s => ({ metric: s.metric, value: [now, s.value] }));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ status: 'success', data: { result } }));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const one = (value: string, metric = {}): Answer => [{ metric, value }];
  answers.set(KPI_QUERIES.registration_success, one('99.123'));
  answers.set(KPI_QUERIES.pdu_success, one('NaN'));
  answers.set(KPI_QUERIES.active_ues, one('3'));
  answers.set(KPI_QUERIES.dl_throughput, one('41.237'));
  answers.set('sum(gnb)', one('1'));
  answers.set('up{job=~"open5gs.*"}', one('1', { job: 'open5gs-amf', instance: 'amf:9090' }));
  answers.set('up{job="node"}', one('1', { job: 'node', instance: 'host:9100' }));
  answers.set('100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[1m])))', one('12.4', { instance: 'host:9100' }));
  const source = new PrometheusSource({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, siteName: 'My lab', latitude: 1, longitude: 2 });
  return { answers, state, source, one, close: () => new Promise(done => server.close(done)) };
}

test('real values reach the API, and missing ones stay empty', async () => {
  const p = await fakePrometheus();
  await p.source.start();
  const api = await startApi({ source: p.source });
  try {
    const token = await api.guest();
    const { body } = await api.call('/overview', token);
    assert.equal(body.label, 'Live');
    assert.equal(body.sites[0].name, 'My lab');
    assert.equal(body.sites[0].status, 'healthy');
    assert.equal(body.kpis.registration_success, 99.12);
    assert.equal(body.kpis.active_ues, 3);
    assert.equal(body.kpis.pdu_success, null, 'NaN means nobody tried');
    assert.equal(body.kpis.latency, null, 'Open5GS does not measure latency');
    const history = (await api.call('/kpis/history?site=open5gs&minutes=15', token)).body;
    assert.equal(history.length, 3, 'two old points and the current one');
    const [server] = (await api.call('/hardware', token)).body.servers;
    assert.equal(server.cpu, 12);
    assert.equal(server.temperature, null);
  } finally { await api.close(); await p.close(); }
});

test('alarms follow the network and clear by themselves', async () => {
  const p = await fakePrometheus();
  try {
    await p.source.start();
    p.answers.set('sum(gnb)', p.one('0'));
    p.answers.set('up{job=~"open5gs.*"}', p.one('0', { job: 'open5gs-amf', instance: 'amf:9090' }));
    await p.source.refresh();
    await p.source.refresh();
    assert.deepEqual(p.source.alarms().map(a => a.problem).sort(), ['Network function down', 'No gNodeB connected']);
    assert.equal(p.source.sites()[0].status, 'critical');
    p.answers.set('sum(gnb)', p.one('1'));
    p.answers.set('up{job=~"open5gs.*"}', p.one('1', { job: 'open5gs-amf', instance: 'amf:9090' }));
    await p.source.refresh();
    assert.ok(p.source.alarms().every(a => a.clearedAt));
  } finally { await p.close(); }
});

test('a silent Prometheus raises one alarm and old values are not repeated', async () => {
  const p = await fakePrometheus();
  try {
    await p.source.start();
    p.state.down = true;
    await p.source.refresh();
    await p.source.refresh();
    assert.deepEqual(p.source.alarms().map(a => a.problem), ['Prometheus is not answering']);
    assert.equal(p.source.latest().sites.open5gs.active_ues, null);
    p.state.down = false;
    await p.source.refresh();
    assert.ok(p.source.alarms()[0].clearedAt);
  } finally { await p.close(); }
});

test('nobody can start faults or reboot servers on a real network', async () => {
  const p = await fakePrometheus();
  await p.source.start();
  const api = await startApi({ source: p.source });
  try {
    const admin = await api.admin();
    assert.equal((await api.call('/faults', admin, 'POST', { type: 'radio_down', target: 'x' })).status, 400);
    assert.equal((await api.call('/hardware/servers/host:9100/actions', admin, 'POST', { action: 'reboot' })).status, 409);
  } finally { await api.close(); await p.close(); }
});

test('settings: prometheus needs an address', () => {
  const env = { JWT_SECRET: 's'.repeat(32), ADMIN_PASSWORD: 'a-long-password', DATA_SOURCE: 'prometheus' };
  assert.throws(() => loadConfig(env), /PROMETHEUS_URL/);
  assert.equal(loadConfig({ ...env, PROMETHEUS_URL: 'http://127.0.0.1:9091/' }).prometheus?.url, 'http://127.0.0.1:9091');
  assert.equal(loadConfig({ ...env, DATA_SOURCE: 'demo' }).prometheus, null);
});
