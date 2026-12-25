import { Request, Response, Router } from 'express';
import { identity, requireAuth } from '../auth';
import { KPIS } from '../sim/catalog';
import { InvalidFault } from '../sim/simulator';
import { NetworkSource, Sample, ServerAction } from '../sim/types';

const RANGES = [15, 60, 360];
const MAX_POINTS = 180;

function combine(sample: Sample, site: string, kpiId: string): number | null {
  const kpi = KPIS.find(k => k.id === kpiId)!;
  const values = (site === 'all' ? Object.values(sample.sites) : [sample.sites[site]])
    .map(s => s[kpiId])
    .filter((v): v is number => v !== null);
  if (!values.length) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((kpi.combine === 'sum' ? sum : sum / values.length) * 100) / 100;
}

/** Reads ?site and ?minutes, or answers 400. */
function query(req: Request, res: Response, source: NetworkSource): { site: string; minutes: number } | null {
  const site = String(req.query.site ?? 'all');
  const minutes = Number(req.query.minutes ?? 60);
  if (!['all', ...source.sites().map(s => s.id)].includes(site) || !RANGES.includes(minutes)) {
    res.status(400).json({ message: 'Unknown site or time range.' });
    return null;
  }
  return { site, minutes };
}

function history(source: NetworkSource, site: string, minutes: number) {
  const samples = source.history(minutes);
  const step = Math.max(1, Math.ceil(samples.length / MAX_POINTS));
  // Count back from the newest sample so the latest value is always included.
  return samples
    .filter((_, i) => (samples.length - 1 - i) % step === 0)
    .map(s => ({ time: new Date(s.time).toISOString(), values: Object.fromEntries(KPIS.map(k => [k.id, combine(s, site, k.id)])) }));
}

function csv(res: Response, name: string, rows: (string | number | null)[][]): void {
  const cell = (value: string | number | null) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  res.type('text/csv').attachment(name).send(rows.map(r => r.map(cell).join(',')).join('\r\n'));
}

export function networkRoutes(source: NetworkSource, secret: string): Router {
  const router = Router();
  const anyone = requireAuth(secret);
  const member = requireAuth(secret, 'user', 'admin');
  const admin = requireAuth(secret, 'admin');

  const overview = () => ({
    label: source.label,
    time: new Date(source.latest().time).toISOString(),
    sites: source.sites(),
    kpis: Object.fromEntries(KPIS.map(k => [k.id, combine(source.latest(), 'all', k.id)])),
    alarms: source.alarms().filter(a => !a.clearedAt)
  });

  router.get('/overview', anyone, (_req, res) => res.json(overview()));
  router.get('/kpis/catalog', anyone, (_req, res) => {
    res.json(KPIS.map(({ base, swing, combine: _, ...kpi }) => kpi));
  });
  router.get('/kpis/history', anyone, (req, res) => {
    const q = query(req, res, source);
    if (q) res.json(history(source, q.site, q.minutes));
  });
  router.get('/alarms', anyone, (req, res) => {
    const cleared = req.query.state === 'history';
    res.json(source.alarms().filter(a => Boolean(a.clearedAt) === cleared));
  });
  router.get('/hardware', anyone, (_req, res) => res.json({ sites: source.sites(), ...source.hardware() }));

  router.post('/alarms/:id/acknowledge', admin, (req, res) => {
    const alarm = source.acknowledge(String(req.params.id), identity(res).username);
    if (alarm) res.json(alarm);
    else res.status(404).json({ message: 'Alarm not found.' });
  });
  router.get('/faults', admin, (_req, res) => res.json(source.faults()));
  router.post('/faults', admin, (req, res) => {
    try {
      res.status(201).json(source.trigger(req.body?.type, req.body?.target));
    } catch (error) {
      if (!(error instanceof InvalidFault)) throw error;
      res.status(400).json({ message: error.message });
    }
  });
  router.delete('/faults/:id', admin, (req, res) => {
    if (source.clear(String(req.params.id))) res.status(204).end();
    else res.status(404).json({ message: 'Fault not found.' });
  });
  router.post('/hardware/servers/:id/actions', admin, (req, res) => {
    const action = req.body?.action as ServerAction;
    if (!['reboot', 'maintenance', 'resume'].includes(action)) {
      res.status(400).json({ message: 'Action must be reboot, maintenance or resume.' });
      return;
    }
    if (!source.controls) {
      res.status(409).json({ message: 'Server actions are off when real data is connected.' });
      return;
    }
    const server = source.serverAction(String(req.params.id), action);
    if (server) res.json(server);
    else res.status(404).json({ message: 'Server not found.' });
  });

  router.get('/export/kpis.csv', member, (req, res) => {
    const q = query(req, res, source);
    if (!q) return;
    csv(res, `${source.label.toLowerCase()}-kpis-${q.site}-${q.minutes}m.csv`, [
      ['time', ...KPIS.map(k => `${k.name} (${k.unit})`)],
      ...history(source, q.site, q.minutes).map(row => [row.time, ...KPIS.map(k => row.values[k.id])])
    ]);
  });
  router.get('/export/alarms.csv', member, (_req, res) => {
    csv(res, `${source.label.toLowerCase()}-alarms.csv`, [
      ['raised', 'cleared', 'severity', 'problem', 'target', 'site', 'acknowledged by'],
      ...source.alarms().map(a => [a.raisedAt, a.clearedAt, a.severity, a.problem, a.target, a.siteId, a.acknowledgedBy])
    ]);
  });

  // Live updates as server-sent events. The browser reads it with fetch, so the token stays in a header.
  router.get('/stream', anyone, (req, res) => {
    // no-transform and X-Accel-Buffering stop proxies from holding the stream back; the comment line is a heartbeat so idle timeouts do not cut it.
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const send = () => res.write(`data: ${JSON.stringify(overview())}\n\n`);
    res.write('retry: 3000\n\n');
    send();
    const stop = source.onUpdate(send);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000);
    req.on('close', () => { clearInterval(heartbeat); stop(); });
  });

  return router;
}
