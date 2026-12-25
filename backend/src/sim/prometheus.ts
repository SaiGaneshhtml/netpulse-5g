import { InvalidFault } from './simulator';
import { Alarm, Fault, NetworkSource, Radio, Sample, Server, Site, Status } from './types';

export const POLL_MS = 10_000;
export const LIVE_SITE = 'open5gs';
const HISTORY_MS = 6 * 60 * 60_000;
const MAX_ALARMS = 500;

const success = (done: string, asked: string) => `100 * sum(increase(${done}[5m])) / sum(increase(${asked}[5m]))`;
const mbps = (bytes: string) => `sum(rate(${bytes}[1m])) * 8 / 1e6`;

/**
 * KPIs that Open5GS can answer. Metric names come from its amf, smf and upf metrics.c files.
 * The core does not measure radio quality, handovers or latency, so those KPIs stay empty instead of being guessed.
 */
export const KPI_QUERIES: Record<string, string> = {
  registration_success: success('fivegs_amffunction_rm_reginitsucc', 'fivegs_amffunction_rm_reginitreq'),
  pdu_success: success('fivegs_smffunction_sm_pdusessioncreationsucc', 'fivegs_smffunction_sm_pdusessioncreationreq'),
  dl_throughput: mbps('fivegs_ep_n3_gtp_outdatavolumeqosleveln3upf'),
  ul_throughput: mbps('fivegs_ep_n3_gtp_indatavolumeqosleveln3upf'),
  active_ues: 'sum(ran_ue)',
  pdu_sessions: 'sum(fivegs_smffunction_sm_sessionnbr)'
};
const EMPTY_KPIS = ['rrc_success', 'handover_success', 'prb_dl', 'prb_ul', 'latency', 'packet_loss', 'availability'];

const QUERIES = {
  gnb: 'sum(gnb)',
  functions: 'up{job=~"open5gs.*"}',
  hosts: 'up{job="node"}',
  cpu: '100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[1m])))',
  memory: '100 * (1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)',
  temperature: 'max by (instance) (node_hwmon_temp_celsius)'
};

interface Series { metric: Record<string, string>; value?: [number, string]; values?: [number, string][] }

export interface PrometheusOptions {
  url: string;
  siteName: string;
  latitude: number;
  longitude: number;
}

/** Prometheus answers "NaN" when nothing happened, for example no registrations in five minutes. */
function numberOf(id: string, text: string | undefined): number | null {
  const value = Number(text ?? 'NaN');
  if (!Number.isFinite(value)) return null;
  // increase() estimates, so a success rate can land slightly above 100.
  return Math.round((id.endsWith('_success') ? Math.min(100, value) : value) * 100) / 100;
}

/** Reads a real Open5GS core through Prometheus. It only reads: it never changes the network. */
export class PrometheusSource implements NetworkSource {
  readonly label = 'Live';
  readonly controls = false;
  private readonly site: Site;
  private samples: Sample[] = [];
  private servers: Server[] = [];
  private alarmLog: Alarm[] = [];
  private listeners = new Set<() => void>();
  private nextId = 1;
  private busy = false;

  constructor(private readonly options: PrometheusOptions) {
    this.site = { id: LIVE_SITE, name: options.siteName, latitude: options.latitude, longitude: options.longitude };
    this.samples.push(this.sample(Date.now(), {}));
  }

  /** Loads the past six hours, then the current values. */
  async start(): Promise<void> {
    try {
      await this.backfill();
    } catch (error) {
      console.error(`Prometheus history is not available: ${(error as Error).message}`);
    }
    await this.refresh();
  }

  async refresh(now = Date.now()): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const ids = Object.keys(KPI_QUERIES);
      const [kpis, gnb, functions, hosts, cpu, memory, temperature] = await Promise.all([
        Promise.all(ids.map(id => this.query(KPI_QUERIES[id]))),
        this.query(QUERIES.gnb), this.query(QUERIES.functions), this.query(QUERIES.hosts),
        this.query(QUERIES.cpu), this.query(QUERIES.memory), this.query(QUERIES.temperature)
      ]);
      this.push(this.sample(now, Object.fromEntries(ids.map((id, i) => [id, numberOf(id, kpis[i][0]?.value?.[1])]))));
      this.servers = this.readServers(now, hosts, cpu, memory, temperature);
      this.updateAlarms(now, this.problems(gnb, functions));
    } catch (error) {
      console.error(`Prometheus did not answer: ${(error as Error).message}`);
      this.push(this.sample(now, {}));
      // Other alarms stay as they were, because their state is unknown now.
      this.updateAlarms(now, new Map([['prometheus', { target: 'prometheus', severity: 'critical', problem: 'Prometheus is not answering' }]]), true);
    } finally {
      this.busy = false;
    }
    this.listeners.forEach(listener => listener());
  }

  private async get(path: string, params: Record<string, string>): Promise<Series[]> {
    const url = new URL(`${this.options.url}/api/v1/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { status: string; data?: { result: Series[] } };
    if (body.status !== 'success' || !body.data) throw new Error('unexpected answer');
    return body.data.result;
  }

  private query(query: string): Promise<Series[]> {
    return this.get('query', { query });
  }

  private async backfill(): Promise<void> {
    const end = Math.floor(Date.now() / 1000), start = end - HISTORY_MS / 1000;
    const byTime = new Map<number, Record<string, number | null>>();
    await Promise.all(Object.entries(KPI_QUERIES).map(async ([id, query]) => {
      const [series] = await this.get('query_range', { query, start: String(start), end: String(end), step: '60' });
      for (const [time, text] of series?.values ?? []) {
        const row = byTime.get(time) ?? {};
        row[id] = numberOf(id, text);
        byTime.set(time, row);
      }
    }));
    if (byTime.size) this.samples = [...byTime].sort((a, b) => a[0] - b[0]).map(([time, values]) => this.sample(time * 1000, values));
  }

  private sample(time: number, values: Record<string, number | null>): Sample {
    const all = [...Object.keys(KPI_QUERIES), ...EMPTY_KPIS];
    return { time, sites: { [LIVE_SITE]: Object.fromEntries(all.map(id => [id, values[id] ?? null])) } };
  }

  private push(sample: Sample): void {
    this.samples.push(sample);
    while (this.samples[0].time < sample.time - HISTORY_MS) this.samples.shift();
  }

  private readServers(now: number, hosts: Series[], cpu: Series[], memory: Series[], temperature: Series[]): Server[] {
    const read = (list: Series[], instance: string) => {
      const value = Number(list.find(s => s.metric.instance === instance)?.value?.[1] ?? 'NaN');
      return Number.isFinite(value) ? Math.round(value) : null;
    };
    return hosts.map(host => {
      const instance = host.metric.instance;
      const up = host.value?.[1] === '1';
      const load = read(cpu, instance) ?? 0, used = read(memory, instance) ?? 0, heat = read(temperature, instance);
      const status: Status = !up || (heat ?? 0) >= 85 ? 'critical' : load >= 90 || used >= 90 ? 'warning' : 'healthy';
      return {
        id: instance, siteId: LIVE_SITE, name: host.metric.nodename ?? instance, state: up ? 'running' : 'offline',
        cpu: load, memory: used, temperature: heat, status,
        lastSeen: up ? new Date(now).toISOString() : this.servers.find(s => s.id === instance)?.lastSeen ?? ''
      };
    });
  }

  private problems(gnb: Series[], functions: Series[]) {
    const found = new Map<string, Pick<Alarm, 'target' | 'severity' | 'problem'>>();
    if (!functions.length) found.set('no-targets', { target: LIVE_SITE, severity: 'critical', problem: 'No Open5GS targets in Prometheus' });
    for (const f of functions) {
      const name = f.metric.job;
      if (f.value?.[1] !== '1') found.set(`down:${name}:${f.metric.instance}`, { target: name, severity: 'critical', problem: 'Network function down' });
    }
    if (gnb.length && Number(gnb[0].value?.[1]) === 0) found.set('no-gnb', { target: LIVE_SITE, severity: 'critical', problem: 'No gNodeB connected' });
    for (const s of this.servers) {
      if (s.state === 'offline') found.set(`host:${s.id}`, { target: s.id, severity: 'critical', problem: 'Server unreachable' });
      else if ((s.temperature ?? 0) >= 85) found.set(`heat:${s.id}`, { target: s.id, severity: 'critical', problem: 'Server temperature too high' });
    }
    return found;
  }

  private updateAlarms(now: number, found: Map<string, Pick<Alarm, 'target' | 'severity' | 'problem'>>, keepOthers = false): void {
    const time = new Date(now).toISOString();
    for (const alarm of this.alarmLog) {
      if (!alarm.clearedAt && !found.has(alarm.faultId) && !keepOthers) alarm.clearedAt = time;
    }
    for (const [key, problem] of found) {
      if (this.alarmLog.some(a => a.faultId === key && !a.clearedAt)) continue;
      this.alarmLog.unshift({ id: `alarm-${this.nextId++}`, faultId: key, ...problem, siteId: LIVE_SITE, raisedAt: time, clearedAt: null, acknowledgedBy: null });
    }
    this.alarmLog.length = Math.min(this.alarmLog.length, MAX_ALARMS);
  }

  onUpdate(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  sites(): (Site & { status: Status })[] {
    const active = this.alarmLog.filter(a => !a.clearedAt);
    const status: Status = active.some(a => a.severity === 'critical') ? 'critical'
      : active.length || this.servers.some(s => s.status !== 'healthy') ? 'warning' : 'healthy';
    return [{ ...this.site, status }];
  }

  /** Open5GS reports how many gNodeBs are connected but not which ones, so no radio list is made up. */
  hardware(): { servers: Server[]; radios: Radio[] } {
    return { servers: this.servers.map(s => ({ ...s })), radios: [] };
  }

  latest(): Sample {
    return this.samples[this.samples.length - 1];
  }

  history(minutes: number): Sample[] {
    const from = this.latest().time - minutes * 60_000;
    return this.samples.filter(s => s.time >= from);
  }

  alarms(): Alarm[] {
    return this.alarmLog.map(a => ({ ...a }));
  }

  faults(): Fault[] {
    return [];
  }

  acknowledge(alarmId: string, username: string): Alarm | null {
    const alarm = this.alarmLog.find(a => a.id === alarmId);
    if (!alarm) return null;
    alarm.acknowledgedBy ??= username;
    this.listeners.forEach(listener => listener());
    return { ...alarm };
  }

  trigger(): Fault {
    throw new InvalidFault('Demo faults are off when real data is connected.');
  }

  clear(): boolean {
    return false;
  }

  serverAction(): Server | null {
    return null;
  }
}
