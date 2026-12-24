import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { DataService } from '../../core/data.service';
import { LiveService } from '../../core/live.service';
import { KpiInfo, Overview as OverviewData } from '../../core/models';
import { Overview } from './overview';

const catalog: KpiInfo[] = [
  { id: 'registration_success', name: 'Registration success', group: 'Access', unit: '%', explanation: 'Devices that register.', bad: 'low', warning: 98, critical: 96 },
  { id: 'latency', name: 'Latency', group: 'Quality', unit: 'ms', explanation: 'Packet delay.', bad: 'high', warning: 20, critical: 35 },
  { id: 'active_ues', name: 'Active UEs', group: 'Traffic', unit: 'UEs', explanation: 'Devices in use.', bad: null, warning: null, critical: null }
];

const data = (overrides: Partial<OverviewData> = {}): OverviewData => ({
  label: 'Demo',
  time: '2026-01-01T10:00:00.000Z',
  sites: [
    { id: 's1', name: 'Demo North', latitude: 0, longitude: 0, status: 'healthy' },
    { id: 's2', name: 'Demo East', latitude: 0, longitude: 0, status: 'critical' }
  ],
  kpis: { registration_success: 99.1, latency: 41, active_ues: 800 },
  alarms: [{ id: 'a1', severity: 'critical', problem: 'Radio unit unreachable', target: 'radio-2', siteId: 's2', raisedAt: '2026-01-01T09:58:00.000Z', clearedAt: null, acknowledgedBy: null }],
  ...overrides
});

function setup(overview: OverviewData | null, state = 'live') {
  const live = { data: signal(overview), state: signal(state), start: vi.fn(), stop: vi.fn() };
  const api = {
    catalog: vi.fn(() => of(catalog)),
    history: vi.fn(() => of([{ time: '2026-01-01T09:00:00.000Z', values: { latency: 10 } }, { time: '2026-01-01T09:30:00.000Z', values: { latency: 12 } }]))
  };
  TestBed.configureTestingModule({
    imports: [Overview],
    providers: [provideRouter([]), { provide: LiveService, useValue: live }, { provide: ApiService, useValue: api }, { provide: DataService, useValue: { alarms: () => of([]) } }]
  });
  const fixture = TestBed.createComponent(Overview);
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, live, fixture };
}

describe('Overview', () => {
  it('summarises the network and labels the data as demo', async () => {
    const { el, fixture } = setup(data());
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent).toBe('1 of 2 sites needs attention now');
    expect(el.textContent).toContain('Demo data');
  });

  it('shows each site with its status in words and links to the inventory', async () => {
    const { el, fixture } = setup(data());
    await fixture.whenStable();
    const sites = [...el.querySelectorAll('.sites li')];
    expect(sites.length).toBe(2);
    expect(sites[0].textContent).toContain('Demo North');
    expect(sites[0].textContent).toContain('Healthy');
    expect(sites[1].textContent).toContain('Critical');
    expect(sites[1].textContent).toContain('1 alarm');
    expect(sites[1].querySelector('a')?.getAttribute('href')).toBe('/inventory?site=s2');
  });

  it('shows key KPIs with a value, a status word and a link', async () => {
    const { el, fixture } = setup(data());
    await fixture.whenStable();
    fixture.detectChanges();
    const tiles = [...el.querySelectorAll('.tiles li')];
    expect(tiles.length).toBe(3);
    const latency = tiles.find(t => t.textContent?.includes('Latency'))!;
    expect(latency.textContent).toContain('41.0');
    expect(latency.textContent).toContain('Critical');
    expect(latency.querySelector('a')?.getAttribute('href')).toBe('/kpis?kpi=latency');
    expect(latency.querySelector('svg path')).not.toBeNull();
  });

  it('lists the latest alarms, each linking to the alarms screen', async () => {
    const { el, fixture } = setup(data());
    await fixture.whenStable();
    const alarm = el.querySelector('.alarms li')!;
    expect(alarm.textContent).toContain('Radio unit unreachable');
    expect(alarm.textContent).toContain('Demo East');
    expect(alarm.textContent).toContain('Critical');
    expect(alarm.querySelector('a')?.getAttribute('href')).toBe('/alarms?alarm=a1');
  });

  it('draws the charts from the history, each with a table of the same numbers', async () => {
    const { el, fixture } = setup(data());
    await new Promise(done => setTimeout(done, 20)); // the first history request starts on a timer
    fixture.detectChanges();
    const titles = [...el.querySelectorAll('app-chart-card h3')].map(h => h.textContent);
    expect(titles).toContain('Where the devices are');
    expect(titles.length).toBe(8);
    const card = [...el.querySelectorAll('app-chart-card')].find(c => c.textContent?.includes('Which site is busiest'))!;
    card.querySelector<HTMLButtonElement>('.swap')!.click();
    fixture.detectChanges();
    expect([...card.querySelectorAll('tbody th')].map(t => t.textContent)).toEqual(['North', 'East', 'Central', 'South', 'West']);
  });

  it('gives the sky a storm when a site is critical', async () => {
    const { el, fixture } = setup(data());
    await fixture.whenStable();
    expect(el.querySelector('app-sky')?.classList).toContain('critical');
    expect(el.querySelectorAll('app-tower .bolt').length).toBe(1);
  });

  it('says so when there are no alarms', async () => {
    const quiet = data({ alarms: [], sites: [{ id: 's1', name: 'Demo North', latitude: 0, longitude: 0, status: 'healthy' }] });
    const { el, fixture } = setup(quiet);
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent).toBe('All 1 sites are healthy');
    expect(el.querySelector('.empty')?.textContent).toContain('No active alarms');
  });

  it('shows a loading state before the first update', () => {
    const { el } = setup(null, 'connecting');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Loading the network status');
    expect(el.querySelector('h1')).toBeNull();
  });

  it('offers a retry when the server is unreachable', () => {
    const { el, live } = setup(null, 'offline');
    expect(el.querySelector('h1')?.textContent).toContain("Can't load the network status");
    el.querySelector<HTMLButtonElement>('button')!.click();
    expect(live.start).toHaveBeenCalled();
  });
});
