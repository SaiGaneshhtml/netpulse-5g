import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers';

let api: Awaited<ReturnType<typeof startApi>>;
before(async () => { api = await startApi(); });
after(() => api.close());

/** A small CSV reader that understands quoted cells, enough to check our own output. */
function parse(text: string): string[][] {
  return text.split('\r\n').map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"')));
}

test('KPI export has one column per KPI with units, one row per history point, and a file name', async () => {
  const user = await api.signup('csv_reader');
  const res = await api.call('/export/kpis.csv?site=site-2&minutes=15', user);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/csv/);
  assert.match(res.headers.get('content-disposition') ?? '', /attachment; filename="?demo-kpis-site-2-15m\.csv"?/);

  const rows = parse(res.body);
  const history = (await api.call('/kpis/history?site=site-2&minutes=15', user)).body;
  assert.equal(rows.length, history.length + 1);
  assert.equal(rows[0].length, 14);
  assert.equal(rows[0][0], 'time');
  assert.ok(rows[0].includes('Downlink throughput (Mbps)'));
  assert.ok(rows[0].includes('Latency (ms)'));
  assert.ok(rows.every(r => r.length === 14));
  assert.match(rows[1][0], /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(Number.isFinite(Number(rows[1][1])));
});

test('KPI export follows the site and range that were asked for', async () => {
  const user = await api.signup('csv_ranges');
  const short = parse((await api.call('/export/kpis.csv?site=all&minutes=15', user)).body);
  const long = parse((await api.call('/export/kpis.csv?site=all&minutes=360', user)).body);
  assert.ok(long.length > short.length, 'a longer range has more rows');
  const north = parse((await api.call('/export/kpis.csv?site=site-1&minutes=15', user)).body);
  const east = parse((await api.call('/export/kpis.csv?site=site-2&minutes=15', user)).body);
  assert.notEqual(north[2].join(), east[2].join());
});

test('alarm export lists active and cleared alarms and shows a fault as it happens', async () => {
  const admin = await api.admin();
  const past = await api.call('/faults', admin, 'POST', { type: 'high_load', target: 'site-1' });
  await api.call(`/faults/${past.body.id}`, admin, 'DELETE');
  const before = parse((await api.call('/export/alarms.csv', admin)).body);
  assert.deepEqual(before[0], ['raised', 'cleared', 'severity', 'problem', 'target', 'site', 'acknowledged by']);
  assert.ok(before.length > 1, 'a cleared alarm is exported');
  assert.ok(before.slice(1).every(r => r[1] !== ''), 'all of them are cleared');

  const fault = await api.call('/faults', admin, 'POST', { type: 'radio_down', target: 'radio-1' });
  const during = parse((await api.call('/export/alarms.csv', admin)).body);
  assert.equal(during.length, before.length + 1);
  const row = during.find(r => r[4] === 'radio-1' && r[1] === '')!;
  assert.ok(row, 'an open alarm for radio-1');
  assert.equal(row[2], 'critical');
  await api.call(`/faults/${fault.body.id}`, admin, 'DELETE');
});

test('only signed-in accounts can export, and bad requests are refused', async () => {
  for (const path of ['/export/kpis.csv?site=all&minutes=60', '/export/alarms.csv']) {
    assert.equal((await api.call(path)).status, 401, 'no token');
    assert.equal((await api.call(path, await api.guest())).status, 403, 'guest');
    assert.equal((await api.call(path, await api.signup(`u${path.length}${Math.random().toString(36).slice(2, 7)}`))).status, 200, 'user');
    assert.equal((await api.call(path, await api.admin())).status, 200, 'admin');
  }
  const user = await api.signup('csv_bad');
  assert.equal((await api.call('/export/kpis.csv?site=all&minutes=5', user)).status, 400);
  assert.equal((await api.call('/export/kpis.csv?site=nowhere&minutes=60', user)).status, 400);
});
