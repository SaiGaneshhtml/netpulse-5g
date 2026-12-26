import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Alarm, Radio, Server, Site, Status } from './models';
import { apiUrl } from './api-url';
import { AuthService } from './auth.service';

export type FaultType = 'server_overheat' | 'radio_down' | 'high_load';
export interface Fault { id: string; type: FaultType; target: string; source: 'auto' | 'admin' | 'visitor'; startedAt: number; endsAt: number | null }
export interface SystemHealth {
  enabled: boolean;
  problem: string | null;
  checkedAt: string | null;
  parts: { name: string; state: Status; detail: string }[];
  link: string | null;
}
export interface Hardware { sites: (Site)[]; servers: Server[]; radios: Radio[] }

@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  alarms(state: 'active' | 'history'): Observable<Alarm[]> { return this.http.get<Alarm[]>('/api/alarms', { params: { state } }); }
  hardware(): Observable<Hardware> { return this.http.get<Hardware>('/api/hardware'); }
  /** Admins only. How NetPulse's own containers are, as seen by Agent 5G. */
  system(): Observable<SystemHealth> { return this.http.get<SystemHealth>('/api/system'); }
  faults(): Observable<Fault[]> { return this.http.get<Fault[]>('/api/faults'); }
  acknowledge(id: string): Observable<Alarm> { return this.http.post<Alarm>(`/api/alarms/${id}/acknowledge`, {}); }
  trigger(type: FaultType, target: string): Observable<Fault> { return this.http.post<Fault>('/api/faults', { type, target }); }
  clear(id: string): Observable<unknown> { return this.http.delete(`/api/faults/${id}`); }
  serverAction(id: string, action: 'reboot' | 'maintenance' | 'resume'): Observable<Server> {
    return this.http.post<Server>(`/api/hardware/servers/${id}/actions`, { action });
  }

  /** Downloads a CSV. It uses the signed-in token, so only users and admins can get one. */
  async download(path: string): Promise<void> {
    const response = await fetch(apiUrl(path), { headers: { Authorization: `Bearer ${this.auth.token() ?? ''}` } });
    if (!response.ok) throw new Error(`Download failed with ${response.status}`);
    const name = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'netpulse-demo.csv';
    const url = URL.createObjectURL(await response.blob());
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
