import { after, afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { TICK_MS } from '../src/sim/simulator';
import { startApi } from './helpers';

let api: Awaited<ReturnType<typeof startApi>>;
before(async () => { api = await startApi(); });
after(() => api.close());
// A failing test must not leave a fault behind for the next one.
afterEach(() => api.source.faults().forEach(f => api.source.clear(f.id)));

const kpi = (site: string, id: string) => api.source.latest().sites[site][id]!;
const server = (id: string) => api.source.hardware().servers.find(s => s.id === id)!;
const radio = (id: string) => api.source.hardware().radios.find(r => r.id === id)!;
const siteStatus = (id: string) => api.source.sites().find(s => s.id === id)!.status;
const active = () => api.source.alarms().filter(a => !a.clearedAt);

test('server overheat: temperature, CPU and latency rise, the alarm names the server, and it all recovers', async () => {
  const admin = await api.admin();
  const before = { temp: server('server-1').temperature, cpu: server('server-1').cpu, latency: kpi('site-1', 'latency') };
  const fault = await api.call('/faults', admin, 'POST', { type: 'server_overheat', target: 'server-1' });
  assert.equal(fault.status, 201);

  assert.ok(server('server-1').temperature > before.temp + 15, 'temperature rises');
  assert.ok(server('server-1').cpu > before.cpu, 'CPU rises');
  assert.notEqual(server('server-1').status, 'healthy');
  assert.ok(kpi('site-1', 'latency') > before.latency + 5, 'latency rises');
  assert.equal(siteStatus('site-1'), 'critical');
  assert.equal(active().length, 1);
  assert.equal(active()[0].target, 'server-1');
  assert.equal(active()[0].siteId, 'site-1');

  // The same facts reach the API a browser reads.
  const hardware = (await api.call('/hardware', await api.guest())).body;
  assert.equal(hardware.servers.find((s: { id: string }) => s.id === 'server-1').status, server('server-1').status);
  const overview = (await api.call('/overview', await api.guest())).body;
  assert.equal(overview.alarms.length, 1);
  assert.equal(overview.sites.find((s: { id: string }) => s.id === 'site-1').status, 'critical');

  assert.equal((await api.call(`/faults/${fault.body.id}`, admin, 'DELETE')).status, 204);
  assert.equal(siteStatus('site-1'), 'healthy');
  assert.equal(active().length, 0);
  assert.ok(api.source.alarms().some(a => a.target === 'server-1' && a.clearedAt), 'the alarm moves to history');
});

test('radio down: the radio goes off air, availability and throughput drop', async () => {
  const admin = await api.admin();
  const before = { availability: kpi('site-2', 'availability'), dl: kpi('site-2', 'dl_throughput') };
  const fault = await api.call('/faults', admin, 'POST', { type: 'radio_down', target: 'radio-2' });
  assert.equal(fault.status, 201);
  assert.equal(radio('radio-2').online, false);
  assert.ok(kpi('site-2', 'availability') < before.availability - 5);
  assert.ok(kpi('site-2', 'dl_throughput') < before.dl);
  assert.equal(active()[0].siteId, 'site-2');
  await api.call(`/faults/${fault.body.id}`, admin, 'DELETE');
  assert.equal(radio('radio-2').online, true);
});

test('high load: capacity use and latency climb, fewer phones connect, and the alarm is major', async () => {
  const admin = await api.admin();
  const before = { prb: kpi('site-4', 'prb_dl'), rrc: kpi('site-4', 'rrc_success'), latency: kpi('site-4', 'latency') };
  const fault = await api.call('/faults', admin, 'POST', { type: 'high_load', target: 'site-4' });
  assert.equal(fault.status, 201);
  assert.ok(kpi('site-4', 'prb_dl') > before.prb + 10);
  assert.ok(kpi('site-4', 'rrc_success') < before.rrc, 'fewer phones connect');
  assert.ok(kpi('site-4', 'latency') > before.latency, 'latency rises');
  assert.equal(siteStatus('site-4'), 'warning');
  assert.equal(active()[0].severity, 'major');
  await api.call(`/faults/${fault.body.id}`, admin, 'DELETE');
});

test('a fault only touches its own site, and the network total moves with it', async () => {
  const admin = await api.admin();
  const other = kpi('site-3', 'availability');
  const network = (await api.call('/overview', admin)).body.kpis.availability;
  const fault = await api.call('/faults', admin, 'POST', { type: 'radio_down', target: 'radio-5' });
  assert.ok(Math.abs(kpi('site-3', 'availability') - other) < 1, 'other sites keep their values');
  assert.ok((await api.call('/overview', admin)).body.kpis.availability < network, 'the network average drops');
  await api.call(`/faults/${fault.body.id}`, admin, 'DELETE');
});

test('faults cannot be doubled, and targets must exist for that fault', async () => {
  const admin = await api.admin();
  const first = await api.call('/faults', admin, 'POST', { type: 'server_overheat', target: 'server-3' });
  assert.equal((await api.call('/faults', admin, 'POST', { type: 'server_overheat', target: 'server-3' })).status, 400);
  assert.equal((await api.call('/faults', admin, 'POST', { type: 'server_overheat', target: 'radio-1' })).status, 400);
  assert.equal((await api.call('/faults', admin, 'POST', { type: 'meltdown', target: 'server-3' })).status, 400);
  assert.equal((await api.call('/faults/fault-does-not-exist', admin, 'DELETE')).status, 404);
  await api.call(`/faults/${first.body.id}`, admin, 'DELETE');
});

test('acknowledging an alarm records who did it, and only admins can', async () => {
  const admin = await api.admin();
  const fault = await api.call('/faults', admin, 'POST', { type: 'high_load', target: 'site-5' });
  const id = active()[0].id;
  assert.equal((await api.call(`/alarms/${id}/acknowledge`, await api.guest(), 'POST')).status, 403);
  assert.equal((await api.call(`/alarms/${id}/acknowledge`, await api.signup('alarm_reader'), 'POST')).status, 403);
  assert.equal((await api.call('/alarms/alarm-nope/acknowledge', admin, 'POST')).status, 404);
  assert.equal((await api.call(`/alarms/${id}/acknowledge`, admin, 'POST')).body.acknowledgedBy, 'admin');
  const list = (await api.call('/alarms?state=active', admin)).body;
  assert.equal(list.find((a: { id: string }) => a.id === id).acknowledgedBy, 'admin');
  await api.call(`/faults/${fault.body.id}`, admin, 'DELETE');
  assert.equal((await api.call('/alarms?state=active', admin)).body.length, 0);
  assert.ok((await api.call('/alarms?state=history', admin)).body.some((a: { id: string }) => a.id === id));
});

test('maintenance and reboot change a server, and a reboot clears its fault', async () => {
  const admin = await api.admin();
  await api.call('/faults', admin, 'POST', { type: 'server_overheat', target: 'server-6' });
  assert.equal(active().length, 1);
  const act = (action: string) => api.call('/hardware/servers/server-6/actions', admin, 'POST', { action });
  assert.equal((await act('reboot')).body.state, 'rebooting');
  assert.equal(active().length, 0, 'the fault ends with the reboot');
  assert.equal((await act('maintenance')).body.state, 'maintenance');
  assert.equal((await act('resume')).body.state, 'running');
  assert.equal((await api.call('/hardware/servers/server-99/actions', admin, 'POST', { action: 'reboot' })).status, 404);
  assert.equal((await api.call('/hardware/servers/server-6/actions', await api.guest(), 'POST', { action: 'reboot' })).status, 403);
});

test('history returns the 13 KPIs, grows with the range, and checks its inputs', async () => {
  const token = await api.guest();
  const hour = (await api.call('/kpis/history?site=all&minutes=60', token)).body;
  const six = (await api.call('/kpis/history?site=all&minutes=360', token)).body;
  const quarter = (await api.call('/kpis/history?site=all&minutes=15', token)).body;
  assert.ok(quarter.length > 0 && quarter.length < hour.length);
  assert.ok(six.length >= hour.length);
  assert.ok(six.length <= 400, 'long ranges are thinned so charts stay light');
  assert.equal(Object.keys(hour[0].values).length, 13);
  assert.equal(hour.at(-1).time, new Date(api.source.latest().time).toISOString(), 'the newest point is always included');
  assert.equal((await api.call('/kpis/history?site=all&minutes=7', token)).status, 400);
  assert.equal((await api.call('/kpis/history?site=moon&minutes=60', token)).status, 400);
});

test('the network total adds up sites for volumes and averages them for rates', async () => {
  const overview = (await api.call('/overview', await api.guest())).body;
  const sites = api.source.latest().sites;
  const sum = Object.values(sites).reduce((t, s) => t + s.active_ues!, 0);
  const avg = Object.values(sites).reduce((t, s) => t + s.availability!, 0) / 5;
  assert.ok(Math.abs(overview.kpis.active_ues - sum) < 1);
  assert.ok(Math.abs(overview.kpis.availability - avg) < 0.05);
});
