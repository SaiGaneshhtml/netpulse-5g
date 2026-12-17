export type Status = 'healthy' | 'warning' | 'critical';
export type FaultType = 'server_overheat' | 'radio_down' | 'high_load';
export type ServerAction = 'reboot' | 'maintenance' | 'resume';

export interface Site {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface Server {
  id: string;
  siteId: string;
  name: string;
  state: 'running' | 'maintenance' | 'rebooting';
  cpu: number;
  memory: number;
  temperature: number;
  status: Status;
  lastSeen: string;
}

export interface Radio {
  id: string;
  siteId: string;
  name: string;
  online: boolean;
  status: Status;
  lastSeen: string;
}

export interface Fault {
  id: string;
  type: FaultType;
  target: string;
  source: 'auto' | 'admin';
  startedAt: number;
  endsAt: number | null;
}

export interface Alarm {
  id: string;
  faultId: string;
  severity: 'critical' | 'major';
  problem: string;
  target: string;
  siteId: string;
  raisedAt: string;
  clearedAt: string | null;
  acknowledgedBy: string | null;
}

export interface Sample {
  time: number;
  /** KPI id to value, per site id. */
  sites: Record<string, Record<string, number | null>>;
}

/** What the API needs from a data source. A Prometheus source implements the same interface later. */
export interface NetworkSource {
  sites(): (Site & { status: Status })[];
  hardware(): { servers: Server[]; radios: Radio[] };
  latest(): Sample;
  history(minutes: number): Sample[];
  alarms(): Alarm[];
  faults(): Fault[];
  acknowledge(alarmId: string, username: string): Alarm | null;
  trigger(type: FaultType, target: string): Fault;
  clear(faultId: string): boolean;
  serverAction(serverId: string, action: ServerAction): Server | null;
  onUpdate(listener: () => void): () => void;
}
