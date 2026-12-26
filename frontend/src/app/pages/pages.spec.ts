import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { DataService } from '../core/data.service';
import { LiveService } from '../core/live.service';
import { Alarm, KpiInfo } from '../core/models';
import { Alarms } from './alarms/alarms';
import { Inventory } from './inventory/inventory';
import { Kpis } from './kpis/kpis';

// The real map needs a browser layout, so the tests use the drawn fallback map.
vi.mock('leaflet', () => { throw new Error('map not available in tests'); });

const catalog: KpiInfo[] = [
  { id: 'latency', name: 'Latency', group: 'Quality', unit: 'ms', explanation: 'Packet delay.', bad: 'high', warning: 20, critical: 35 },
  { id: 'active_ues', name: 'Active UEs', group: 'Traffic', unit: 'UEs', explanation: 'Devices in use.', bad: null, warning: null, critical: null }
];
const alarm = (over: Partial<Alarm> = {}): Alarm => ({ id: 'a1', severity: 'critical', problem: 'Radio unit unreachable', target: 'radio-2', siteId: 'site-2', raisedAt: '2026-01-01T09:58:00.000Z', clearedAt: null, acknowledgedBy: null, ...over });
const live = { data: signal({ label: 'Demo', time: '2026-01-01T10:00:00.000Z', sites: [], kpis: {}, alarms: [] }), state: signal('live'), start: vi.fn(), stop: vi.fn() };
const auth = (role: string) => ({ role: signal(role), isGuest: signal(role === 'guest'), user: signal({ username: 'x', role }), token: signal('t') });

function configure(role: string, extra: Record<string, unknown> = {}) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: LiveService, useValue: live }, { provide: AuthService, useValue: auth(role) },
      { provide: ApiService, useValue: { catalog: () => of(catalog), history: () => of([{ time: '2026-01-01T09:00:00Z', values: { latency: 10, active_ues: 100 } }, { time: '2026-01-01T09:30:00Z', values: { latency: 24, active_ues: 120 } }]) } },
      { provide: DataService, useValue: extra }]
  });
}

describe('Kpis', () => {
  it('shows a spotlight with explanation and limits, cards for each KPI, and a sign-up prompt for guests', async () => {
    configure('guest');
    const f = TestBed.createComponent(Kpis);
    f.componentRef.setInput('kpi', 'latency');
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('#spotlight')?.textContent).toContain('Packet delay.');
    expect(el.querySelector('#spotlight')?.textContent).toContain('Warning above 20 ms, critical above 35 ms.');
    expect(el.querySelector('#spotlight')?.textContent).toContain('Warning');
    expect(el.querySelectorAll('.grid li').length).toBe(2);
    expect(el.textContent).toContain('Sign up to download');
    expect(el.textContent).toContain('Demo data');
  });

  it('lets a signed-in user download', async () => {
    configure('user');
    const f = TestBed.createComponent(Kpis);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Download CSV');
  });
});

describe('Alarms', () => {
  const data = (role: string) => {
    configure(role, { alarms: (s: string) => of(s === 'active' ? [alarm(), alarm({ id: 'a2', severity: 'major', problem: 'Server running hot' })] : []), faults: () => of([]), hardware: () => of({ sites: [], servers: [], radios: [] }), acknowledge: vi.fn(() => of(alarm())) });
  };

  it('lists active alarms with counts, and admins can acknowledge', async () => {
    data('admin');
    const f = TestBed.createComponent(Alarms);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('li.alarm').length).toBe(2);
    expect(el.textContent).toContain('Radio unit unreachable');
    expect(el.textContent).toContain('Open for 2 min');
    expect(el.textContent).toContain('Acknowledge');
    expect(el.querySelector('app-fault-panel')).not.toBeNull();
  });

  it('offers sites, not servers, as the target for high load, and shows friendly names on alarms', async () => {
    const hardware = { sites: [{ id: 'site-2', name: 'Demo East', latitude: 0, longitude: 0 }], servers: [{ id: 'server-1', name: 'demo-core-1' }], radios: [{ id: 'radio-2', name: 'demo-radio-2' }] };
    configure('admin', { alarms: () => of([alarm()]), faults: () => of([]), hardware: () => of(hardware) });
    const f = TestBed.createComponent(Alarms);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('demo-radio-2 at Demo East');
    const types = [...el.querySelectorAll<HTMLButtonElement>('.type')];
    types[2].click();
    f.detectChanges();
    const options = [...el.querySelectorAll('#fault-target option')].map(o => o.textContent?.trim());
    expect(options).toEqual(['Pick a site', 'Demo East']);
    types[0].click();
    f.detectChanges();
    expect([...el.querySelectorAll('#fault-target option')].map(o => o.textContent?.trim())).toEqual(['Pick a server', 'demo-core-1']);
  });

  it('hides admin tools from guests', async () => {
    data('guest');
    const f = TestBed.createComponent(Alarms);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect([...el.querySelectorAll('button')].some(b => b.textContent === 'Acknowledge')).toBe(false);
    expect(el.querySelector('app-fault-panel')).toBeNull();
  });
});

describe('Inventory', () => {
  const hardware = {
    sites: [{ id: 'site-1', name: 'Demo North', latitude: 1, longitude: 1 }, { id: 'site-2', name: 'Demo East', latitude: 0, longitude: 2 }],
    servers: [{ id: 'server-1', siteId: 'site-1', name: 'demo-core-1', state: 'running', cpu: 40, memory: 50, temperature: 88, status: 'critical', lastSeen: '2026-01-01T10:00:00Z' }],
    radios: [{ id: 'radio-1', siteId: 'site-2', name: 'demo-radio-1', online: false, status: 'critical', lastSeen: '2026-01-01T10:00:00Z' }]
  };

  it('shows a map, server meters and a radio, and flags what needs attention', async () => {
    const system = vi.fn(() => of({ enabled: false }));
    configure('guest', { hardware: () => of(hardware), system });
    const f = TestBed.createComponent(Inventory);
    f.detectChanges();
    await f.whenStable();
    await new Promise(r => setTimeout(r, 50));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.node').length).toBe(2);
    expect(el.textContent).toContain('demo-core-1');
    expect(el.textContent).toContain('Off air');
    expect(el.textContent).toContain('88 °C');
    expect(el.textContent).not.toContain('Reboot');
    expect(system).not.toHaveBeenCalled(); // System health is for admins
  });

  it('shows server actions and System health to admins only', async () => {
    const parts = [{ name: 'Database', state: 'healthy', detail: 'Working' }];
    configure('admin', { hardware: () => of(hardware), system: () => of({ enabled: true, problem: null, checkedAt: null, link: null, parts }) });
    const f = TestBed.createComponent(Inventory);
    f.detectChanges();
    await f.whenStable();
    await new Promise(r => setTimeout(r, 50));
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Reboot');
    expect((f.nativeElement as HTMLElement).textContent).toContain('System health');
  });
});
