import { KPIS } from './catalog';
import { Alarm, Fault, FaultType, NetworkSource, Radio, Sample, Server, ServerAction, Site, Status } from './types';

export const TICK_MS = 5000;
const HISTORY_MS = 6 * 60 * 60_000;
const MAX_ALARMS = 500;

/** Demo sites are spread over one city so the map has something to show. They are not real cell sites. */
const SITES: Site[] = [
  { id: 'site-1', name: 'Demo North', latitude: 13.075, longitude: 77.59 },
  { id: 'site-2', name: 'Demo East', latitude: 12.985, longitude: 77.71 },
  { id: 'site-3', name: 'Demo Central', latitude: 12.9716, longitude: 77.5946 },
  { id: 'site-4', name: 'Demo South', latitude: 12.88, longitude: 77.61 },
  { id: 'site-5', name: 'Demo West', latitude: 12.97, longitude: 77.48 }
];

const SERVER_SITES: [string, string][] = [
  ['site-1', 'demo-edge-north'], ['site-2', 'demo-edge-east'], ['site-3', 'demo-core-1'],
  ['site-3', 'demo-core-2'], ['site-4', 'demo-edge-south'], ['site-5', 'demo-edge-west']
];

/** KPI changes at a site while a fault is active. */
const EFFECTS: Record<FaultType, Record<string, (value: number) => number>> = {
  server_overheat: {
    latency: v => v * 3, registration_success: v => v - 2.5, pdu_success: v => v - 4.5, packet_loss: v => v + 0.4
  },
  radio_down: {
    availability: () => 0, dl_throughput: () => 0, ul_throughput: () => 0, active_ues: () => 0, pdu_sessions: v => v * 0.05,
    prb_dl: () => 0, prb_ul: () => 0, rrc_success: () => 0, handover_success: v => v - 8
  },
  high_load: {
    prb_dl: () => 94, prb_ul: () => 87, latency: v => v * 2.2, packet_loss: v => v + 0.9, rrc_success: v => v - 1.8,
    active_ues: v => v * 1.8, pdu_sessions: v => v * 1.6
  }
};

const ALARM_TEXT: Record<FaultType, { severity: Alarm['severity']; problem: string }> = {
  server_overheat: { severity: 'critical', problem: 'Server temperature too high' },
  radio_down: { severity: 'critical', problem: 'Radio unit unreachable' },
  high_load: { severity: 'major', problem: 'High PRB utilisation' }
};

export class InvalidFault extends Error {}

export class Simulator implements NetworkSource {
  readonly label = 'Demo';
  readonly controls = true;
  private time: number;
  private samples: Sample[] = [];
  private activeFaults: Fault[] = [];
  private alarmLog: Alarm[] = [];
  private servers: Server[];
  private radios: Radio[];
  private rebootUntil = new Map<string, number>();
  private listeners = new Set<() => void>();
  private nextId = 1;
  private nextAutoFault: number;

  constructor(private options: { autoFaults: boolean; now?: number; random?: () => number }) {
    const now = options.now ?? Date.now();
    this.servers = SERVER_SITES.map(([siteId, name], i) => ({
      id: `server-${i + 1}`, siteId, name, state: 'running', cpu: 0, memory: 0, temperature: 0, status: 'healthy', lastSeen: ''
    }));
    this.radios = SITES.map((site, i) => ({
      id: `radio-${i + 1}`, siteId: site.id, name: `demo-radio-${i + 1}`, online: true, status: 'healthy', lastSeen: ''
    }));
    // Replay the past six hours so charts and alarm history are not empty at start.
    this.time = now - HISTORY_MS;
    this.nextAutoFault = this.time + 20 * 60_000;
    while (this.time <= now) this.step(this.time + TICK_MS, this.time < now - 10 * 60_000 ? 30 * 60_000 : 3 * 60_000);
  }

  tick(now = Date.now()): void {
    this.step(now, 3 * 60_000);
    this.notify();
  }

  private random(): number {
    return (this.options.random ?? Math.random)();
  }

  private step(now: number, autoGap: number): void {
    this.time = now;
    for (const fault of [...this.activeFaults]) {
      if (fault.endsAt !== null && fault.endsAt <= now) this.remove(fault.id);
    }
    if (this.options.autoFaults && now >= this.nextAutoFault) {
      if (!this.activeFaults.some(f => f.source === 'auto')) this.raiseAutoFault();
      this.nextAutoFault = now + autoGap * (0.7 + this.random() * 0.6);
    }
    this.measure();
  }

  private raiseAutoFault(): void {
    const types: FaultType[] = ['server_overheat', 'radio_down', 'high_load'];
    const type = types[Math.floor(this.random() * types.length)];
    const targets = this.targets(type).filter(t => !this.activeFaults.some(f => f.type === type && f.target === t));
    if (!targets.length) return;
    const target = targets[Math.floor(this.random() * targets.length)];
    this.add(type, target, 'auto', this.time + 60_000 + Math.floor(this.random() * 60_000));
  }

  private targets(type: FaultType): string[] {
    if (type === 'server_overheat') return this.servers.map(s => s.id);
    if (type === 'radio_down') return this.radios.map(r => r.id);
    return SITES.map(s => s.id);
  }

  private siteOf(target: string): string {
    return this.servers.find(s => s.id === target)?.siteId ?? this.radios.find(r => r.id === target)?.siteId ?? target;
  }

  private add(type: FaultType, target: string, source: Fault['source'], endsAt: number | null): Fault {
    const fault: Fault = { id: `fault-${this.nextId++}`, type, target, source, startedAt: this.time, endsAt };
    this.activeFaults.push(fault);
    this.alarmLog.unshift({
      id: `alarm-${this.nextId++}`, faultId: fault.id, ...ALARM_TEXT[type], target, siteId: this.siteOf(target),
      raisedAt: new Date(this.time).toISOString(), clearedAt: null, acknowledgedBy: null
    });
    this.alarmLog.length = Math.min(this.alarmLog.length, MAX_ALARMS);
    return fault;
  }

  private remove(faultId: string): boolean {
    const index = this.activeFaults.findIndex(f => f.id === faultId);
    if (index < 0) return false;
    this.activeFaults.splice(index, 1);
    const alarm = this.alarmLog.find(a => a.faultId === faultId);
    if (alarm) alarm.clearedAt = new Date(this.time).toISOString();
    return true;
  }

  private has(type: FaultType, target: string): boolean {
    return this.activeFaults.some(f => f.type === type && f.target === target);
  }

  /** Recomputes hardware readings and one KPI sample from the current faults. */
  private measure(): void {
    const seen = new Date(this.time).toISOString();
    const noise = () => this.random() - 0.5;

    for (const server of this.servers) {
      if (server.state === 'rebooting' && (this.rebootUntil.get(server.id) ?? 0) <= this.time) server.state = 'running';
      const hot = this.has('server_overheat', server.id);
      const idle = server.state !== 'running';
      server.cpu = Math.round(idle ? 3 : (hot ? 94 : 38) + noise() * 8);
      server.memory = Math.round((server.state === 'rebooting' ? 8 : 56) + noise() * 6);
      server.temperature = Math.round((hot ? 91 : idle ? 36 : 52) + noise() * 4);
      server.status = hot ? 'critical' : idle ? 'warning' : 'healthy';
      if (server.state !== 'rebooting') server.lastSeen = seen;
    }
    for (const radio of this.radios) {
      radio.online = !this.has('radio_down', radio.id);
      radio.status = !radio.online ? 'critical' : this.has('high_load', radio.siteId) ? 'warning' : 'healthy';
      if (radio.online) radio.lastSeen = seen;
    }

    const minute = this.time / 60_000;
    const sites: Sample['sites'] = {};
    SITES.forEach((site, s) => {
      const types = new Set(this.activeFaults.filter(f => this.siteOf(f.target) === site.id).map(f => f.type));
      const values: Record<string, number> = {};
      KPIS.forEach((kpi, k) => {
        const wave = Math.sin(minute / 47 + s + k) * 0.6 + Math.sin(minute / 11 + s * 3 + k) * 0.3 + noise() * 0.2;
        let value = kpi.base + wave * kpi.swing;
        for (const type of types) value = EFFECTS[type][kpi.id]?.(value) ?? value;
        value = Math.max(0, kpi.unit === '%' ? Math.min(100, value) : value);
        values[kpi.id] = Math.round(value * 100) / 100;
      });
      sites[site.id] = values;
    });

    this.samples.push({ time: this.time, sites });
    while (this.samples[0].time < this.time - HISTORY_MS) this.samples.shift();
  }

  private notify(): void {
    this.listeners.forEach(listener => listener());
  }

  onUpdate(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  sites(): (Site & { status: Status })[] {
    return SITES.map(site => {
      const mine = [...this.servers, ...this.radios].filter(h => h.siteId === site.id);
      const status: Status = mine.some(h => h.status === 'critical') ? 'critical' : mine.some(h => h.status === 'warning') ? 'warning' : 'healthy';
      return { ...site, status };
    });
  }

  hardware() {
    return { servers: this.servers.map(s => ({ ...s })), radios: this.radios.map(r => ({ ...r })) };
  }

  latest(): Sample {
    return this.samples[this.samples.length - 1];
  }

  history(minutes: number): Sample[] {
    const from = this.time - minutes * 60_000;
    return this.samples.filter(s => s.time >= from);
  }

  alarms(): Alarm[] {
    return this.alarmLog.map(a => ({ ...a }));
  }

  faults(): Fault[] {
    return this.activeFaults.map(f => ({ ...f }));
  }

  acknowledge(alarmId: string, username: string): Alarm | null {
    const alarm = this.alarmLog.find(a => a.id === alarmId);
    if (!alarm) return null;
    alarm.acknowledgedBy ??= username;
    this.notify();
    return { ...alarm };
  }

  trigger(type: FaultType, target: string, options?: { source: Fault['source']; endsAfter: number }): Fault {
    if (!(type in EFFECTS)) throw new InvalidFault('Unknown fault type.');
    if (!this.targets(type).includes(target)) throw new InvalidFault('That target does not exist for this fault.');
    if (this.has(type, target)) throw new InvalidFault('That fault is already active.');
    const fault = this.add(type, target, options?.source ?? 'admin', options ? this.time + options.endsAfter : null);
    this.measure();
    this.notify();
    return { ...fault };
  }

  clear(faultId: string): boolean {
    const cleared = this.remove(faultId);
    if (cleared) {
      this.measure();
      this.notify();
    }
    return cleared;
  }

  serverAction(serverId: string, action: ServerAction): Server | null {
    const server = this.servers.find(s => s.id === serverId);
    if (!server) return null;
    server.state = action === 'maintenance' ? 'maintenance' : action === 'reboot' ? 'rebooting' : 'running';
    if (action === 'reboot') {
      this.rebootUntil.set(serverId, this.time + 30_000);
      // A reboot also fixes an overheating server.
      this.activeFaults.filter(f => f.target === serverId).forEach(f => this.remove(f.id));
    }
    this.measure();
    this.notify();
    return { ...server };
  }
}
