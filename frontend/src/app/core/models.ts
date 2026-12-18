export type Role = 'guest' | 'user' | 'admin';
export type Status = 'healthy' | 'warning' | 'critical';

export interface User {
  username: string;
  role: Role;
}

export interface Session {
  token: string;
  user: User;
}

export interface Site {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  status: Status;
}

export interface Alarm {
  id: string;
  severity: 'critical' | 'major';
  problem: string;
  target: string;
  siteId: string;
  raisedAt: string;
  clearedAt: string | null;
  acknowledgedBy: string | null;
}

export interface Overview {
  label: string;
  time: string;
  sites: Site[];
  kpis: Record<string, number | null>;
  alarms: Alarm[];
}

export interface KpiInfo {
  id: string;
  name: string;
  group: string;
  unit: string;
  explanation: string;
  bad: 'low' | 'high' | null;
  warning: number | null;
  critical: number | null;
}

export interface HistoryPoint {
  time: string;
  values: Record<string, number | null>;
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
