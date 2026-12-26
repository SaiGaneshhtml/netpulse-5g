import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, Injector, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, of, switchMap } from 'rxjs';
import { AuthService, messageOf } from '../../core/auth.service';
import { DataService, Hardware } from '../../core/data.service';
import { LiveService } from '../../core/live.service';
import { Radio, Server, Status } from '../../core/models';
import { DATA_LABEL, LIVE } from '../../core/sites';
import { Bars } from '../../ui/charts/bars';
import { ChartCard } from '../../ui/charts/chart-card';
import { Donut } from '../../ui/charts/donut';
import { Count } from '../../ui/count';
import { MapNode, SiteMap } from '../../ui/site-map';
import { StatusLabel } from '../../ui/status-label';
import { SystemHealthPanel } from '../../ui/system-health';

const worst = (list: Status[]): Status => (list.includes('critical') ? 'critical' : list.includes('warning') ? 'warning' : 'healthy');

@Component({
  selector: 'app-inventory',
  imports: [DatePipe, DecimalPipe, Bars, ChartCard, Count, Donut, SiteMap, StatusLabel, SystemHealthPanel],
  styleUrl: './inventory.css',
  templateUrl: './inventory.html'
})
export class Inventory implements OnInit {
  protected readonly dataLabel = DATA_LABEL;
  protected readonly realData = LIVE;
  private readonly data = inject(DataService);
  private readonly live = inject(LiveService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly auth = inject(AuthService);

  /** Picked with ?site= so Overview can link to one site. */
  readonly site = input<string | undefined>();

  protected readonly hardware = signal<Hardware | null>(null);
  protected readonly failed = signal(false);
  protected readonly error = signal('');
  protected readonly busyId = signal('');
  protected readonly mapFailed = signal(false);

  /** Sites placed on the map from their coordinates. */
  protected readonly map = computed(() => {
    const h = this.hardware();
    if (!h) return { nodes: [] as (MapNode & { x: number; y: number })[], hub: null as { id: string; x: number; y: number } | null };
    const lons = h.sites.map(s => s.longitude), lats = h.sites.map(s => s.latitude);
    const [x0, x1, y0, y1] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
    const nodes: (MapNode & { x: number; y: number })[] = h.sites.map(s => {
      const servers = h.servers.filter(v => v.siteId === s.id), radios = h.radios.filter(r => r.siteId === s.id);
      return {
        id: s.id, name: s.name, latitude: s.latitude, longitude: s.longitude, servers: servers.length, radios: radios.length,
        x: 70 + ((s.longitude - x0) / (x1 - x0 || 1)) * 500,
        y: 30 + ((y1 - s.latitude) / (y1 - y0 || 1)) * 200,
        status: worst([...servers.map(v => v.status), ...radios.map(r => r.status)])
      };
    });
    return { nodes, hub: nodes.find(n => n.name.includes('Central')) ?? nodes[0] ?? null };
  });

  protected readonly selected = computed(() => this.map().nodes.find(n => n.id === this.site()) ?? null);
  protected readonly groups = computed(() => {
    const h = this.hardware();
    if (!h) return [];
    return h.sites
      .filter(s => !this.site() || s.id === this.site())
      .map(s => ({ site: s, servers: h.servers.filter(v => v.siteId === s.id), radios: h.radios.filter(r => r.siteId === s.id) }));
  });
  protected readonly totals = computed(() => {
    const h = this.hardware();
    return { servers: h?.servers.length ?? 0, radios: h?.radios.length ?? 0, attention: [...(h?.servers ?? []), ...(h?.radios ?? [])].filter(d => d.status !== 'healthy').length };
  });

  protected readonly loadSeries = [{ name: 'Processor', color: 'var(--s1)' }, { name: 'Memory', color: 'var(--s3)' }];
  protected readonly heatSeries = [{ name: 'Temperature', color: 'var(--s2)' }];
  protected readonly heatLimit = { name: 'Critical', value: 85 };
  /** The same readings as the cards below, side by side so the odd one out stands out. */
  protected readonly charts = computed(() => {
    const h = this.hardware();
    if (!h) return null;
    const short = (s: Server) => s.name.replace('demo-', '').replace('edge-', '').replace('core-', 'core ');
    const measured = h.servers.filter(s => s.temperature !== null);
    const devices = [...h.servers, ...h.radios];
    const count = (status: Status) => devices.filter(d => d.status === status).length;
    const health = [{ name: 'Healthy', color: 'var(--ok-fill)', value: count('healthy') }, { name: 'Warning', color: 'var(--warn-fill)', value: count('warning') }, { name: 'Critical', color: 'var(--crit-fill)', value: count('critical') }];
    return {
      health,
      load: h.servers.map(s => ({ label: short(s), title: s.name, values: [s.cpu, s.memory] })),
      heat: measured.map(s => ({ label: short(s), title: s.name, values: [s.temperature ?? 0] })),
      healthTable: { head: ['State', 'Devices'], rows: health.map(x => [x.name, x.value]) },
      loadTable: { head: ['Server', 'Processor %', 'Memory %'], rows: h.servers.map(s => [s.name, s.cpu, s.memory]) },
      heatTable: { head: ['Server', 'Temperature in °C'], rows: measured.map(s => [s.name, s.temperature ?? 0]) }
    };
  });

  ngOnInit(): void {
    // Refetch on every live update, so a fault shows up here within seconds.
    combineLatest([toObservable(this.live.data, { injector: this.injector }), toObservable(this.refresh, { injector: this.injector })])
      .pipe(switchMap(() => this.data.hardware().pipe(catchError(() => of(null)))), takeUntilDestroyed(this.destroyRef))
      .subscribe(h => { if (h) { this.hardware.set(h); this.failed.set(false); } else if (!this.hardware()) this.failed.set(true); });
  }
  private readonly refresh = signal(0);

  protected pick(id: string | null): void {
    void this.router.navigate([], { queryParams: { site: id }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected tempStatus(t: number): Status { return t >= 85 ? 'critical' : t >= 75 ? 'warning' : 'healthy'; }
  protected level(v: number): Status { return v >= 90 ? 'critical' : v >= 75 ? 'warning' : 'healthy'; }
  protected stateText(s: Server['state']): string { return s === 'running' ? 'Running' : s === 'maintenance' ? 'In maintenance' : s === 'offline' ? 'Not answering' : 'Rebooting'; }
  protected radioStatus(r: Radio): string { return r.online ? 'On air' : 'Off air'; }

  protected act(server: Server, action: 'reboot' | 'maintenance' | 'resume'): void {
    this.busyId.set(server.id);
    this.error.set('');
    this.data.serverAction(server.id, action).subscribe({
      next: () => { this.busyId.set(''); this.refresh.update(n => n + 1); },
      error: (e: unknown) => { this.busyId.set(''); this.error.set(messageOf(e)); }
    });
  }
}
