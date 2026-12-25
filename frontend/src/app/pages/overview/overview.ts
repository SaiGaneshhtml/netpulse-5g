import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap, timer } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { byKind, recent } from '../../core/alarm-stats';
import { DataService } from '../../core/data.service';
import { kpiStatus, kpiText } from '../../core/kpi';
import { LiveService } from '../../core/live.service';
import { Alarm, HistoryPoint, KpiInfo, Status } from '../../core/models';
import { LIVE, SITES, historyBySite, latestOf, siteShort, valuesOf } from '../../core/sites';
import { Bars } from '../../ui/charts/bars';
import { ChartCard } from '../../ui/charts/chart-card';
import { Donut } from '../../ui/charts/donut';
import { Gauge } from '../../ui/charts/gauge';
import { Heatmap } from '../../ui/charts/heatmap';
import { Series, TableData, format } from '../../ui/charts/scale';
import { Trend } from '../../ui/charts/trend';
import { Count } from '../../ui/count';
import { Sky } from '../../ui/sky';
import { Sparkline } from '../../ui/sparkline';
import { StatusLabel } from '../../ui/status-label';
import { Tower } from '../../ui/tower';

export const KEY_KPIS = ['registration_success', 'pdu_success', 'dl_throughput', 'active_ues', 'latency', 'availability'];
/** Columns in the delay grid: one hour in steps of 5 minutes. */
const HEAT_COLUMNS = 12;
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

@Component({
  selector: 'app-overview',
  imports: [DatePipe, RouterLink, Bars, ChartCard, Count, Donut, Gauge, Heatmap, Sky, Sparkline, StatusLabel, Tower, Trend],
  styleUrl: './overview.css',
  templateUrl: './overview.html'
})
export class Overview implements OnInit {
  private readonly api = inject(ApiService);
  private readonly alarmData = inject(DataService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly live = inject(LiveService);

  private readonly catalog = signal<KpiInfo[]>([]);
  private readonly history = signal<HistoryPoint[]>([]);
  private readonly bySite = signal<HistoryPoint[][]>([]);
  private readonly cleared = signal<Alarm[]>([]);

  protected readonly data = this.live.data;
  protected readonly loadingKpis = signal(true);

  protected readonly sites = computed(() => {
    const data = this.data();
    if (!data) return [];
    return data.sites.map(site => ({ ...site, alarms: data.alarms.filter(a => a.siteId === site.id).length }));
  });

  /** Open5GS does not measure radio use or delay, so those charts are left out when real data is connected. */
  protected readonly radioData = !LIVE;

  protected readonly headline = computed(() => {
    const sites = this.sites();
    if (LIVE && sites.length === 1) return { critical: 'The network needs attention now', warning: 'The network has a warning', healthy: 'The network is healthy' }[sites[0].status];
    const critical = sites.filter(s => s.status === 'critical').length;
    const warning = sites.filter(s => s.status === 'warning').length;
    if (critical) return `${critical} of ${sites.length} sites ${critical === 1 ? 'needs' : 'need'} attention now`;
    if (warning) return `${warning} of ${sites.length} sites ${warning === 1 ? 'has' : 'have'} a warning`;
    return `All ${sites.length} sites are healthy`;
  });

  protected readonly healthySites = computed(() => this.sites().filter(s => s.status === 'healthy').length);

  protected readonly overall = computed<Status>(() => {
    const sites = this.sites();
    return sites.some(s => s.status === 'critical') ? 'critical' : sites.some(s => s.status === 'warning') ? 'warning' : 'healthy';
  });

  protected readonly tiles = computed(() => {
    const data = this.data();
    if (!data) return [];
    return KEY_KPIS.flatMap(id => {
      const info = this.catalog().find(k => k.id === id);
      if (!info) return [];
      const value = data.kpis[id] ?? null;
      const trend = this.history().map(p => p.values[id]).filter((v): v is number => v !== null && v !== undefined);
      return [{ info, value, digits: info.unit === '%' ? 2 : info.unit === 'ms' ? 1 : 0, text: kpiText(info, value), status: kpiStatus(info, value), trend }];
    });
  });

  protected readonly alarms = computed(() => {
    const data = this.data();
    if (!data) return [];
    const names = new Map(data.sites.map(s => [s.id, s.name]));
    return [...data.alarms]
      .sort((a, b) => b.raisedAt.localeCompare(a.raisedAt))
      .slice(0, 6)
      .map(a => ({ ...a, site: names.get(a.siteId) ?? a.siteId, status: (a.severity === 'critical' ? 'critical' : 'warning') as Status }));
  });

  protected readonly times = computed(() => this.history().map(p => p.time));
  protected readonly siteTimes = computed(() => this.bySite()[0]?.map(p => p.time) ?? []);
  protected readonly ready = computed(() => this.history().length > 1);

  private lines(items: [name: string, kpi: string, color: string][]): Series[] {
    return items.map(([name, kpi, color]) => ({ name, color, values: valuesOf(this.history(), kpi) }));
  }
  /** Two lines: what comes down to phones and what goes up from them. */
  protected readonly traffic = computed(() => this.lines([['Download', 'dl_throughput', 'var(--s1)'], ['Upload', 'ul_throughput', 'var(--s2)']]));
  /** Three lines: the three things a phone must do before it can use data. */
  protected readonly access = computed(() => this.lines([...(this.radioData ? [['Reach a tower', 'rrc_success', 'var(--s1)'] as [string, string, string]] : []), ['Register', 'registration_success', 'var(--s2)'], ['Start data', 'pdu_success', 'var(--s3)']]));

  private latest(kpi: string): number[] { return this.bySite().map(points => latestOf(points, kpi) ?? 0); }
  protected readonly devices = computed(() => { const now = this.latest('active_ues'); return SITES.map((s, i) => ({ name: siteShort(s.id), color: s.color, value: Math.round(now[i] ?? 0) })); });
  protected readonly deviceLayers = computed<Series[]>(() => SITES.map((s, i) => ({ name: siteShort(s.id), color: s.color, values: valuesOf(this.bySite()[i] ?? [], 'active_ues') })));
  protected readonly limit = { name: 'Download warning', value: 75 };
  protected readonly loadSeries = [{ name: 'Download', color: 'var(--s1)' }, { name: 'Upload', color: 'var(--s2)' }];
  protected readonly load = computed(() => {
    const down = this.latest('prb_dl'), up = this.latest('prb_ul');
    return SITES.map((s, i) => ({ label: siteShort(s.id), title: s.name, values: [down[i] ?? 0, up[i] ?? 0] }));
  });
  protected readonly gauges = computed(() => (['prb_dl', 'prb_ul'] as const).map((id, i) => {
    const info = this.catalog().find(k => k.id === id);
    const value = this.data()?.kpis[id] ?? 0;
    return { name: i ? 'Upload' : 'Download', color: i ? 'var(--s2)' : 'var(--s1)', value, warning: info?.warning ?? 75, status: (info && kpiStatus(info, value)) ?? 'healthy' };
  }));

  /** Every alarm of the last 6 hours, open or cleared, by what caused it. */
  protected readonly causes = computed(() => {
    const data = this.data();
    return data ? byKind(recent([...data.alarms, ...this.cleared()], Date.parse(data.time), 6)) : [];
  });
  protected readonly causeCount = computed(() => this.causes().reduce((sum, c) => sum + c.value, 0));

  /** Average delay of each site in 5 minute steps. */
  protected readonly heat = computed(() => {
    const steps = (list: HistoryPoint[]) => Array.from({ length: HEAT_COLUMNS }, (_, c) => list.slice(Math.floor((c * list.length) / HEAT_COLUMNS), Math.floor(((c + 1) * list.length) / HEAT_COLUMNS)));
    return {
      columns: steps(this.bySite()[0] ?? []).map(part => (part[0] ? clock(part[0].time) : '')),
      rows: SITES.map((s, i) => ({
        name: siteShort(s.id),
        values: steps(this.bySite()[i] ?? []).map(part => {
          const v = valuesOf(part, 'latency').filter((n): n is number => n !== null);
          return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
        })
      }))
    };
  });

  /** The same numbers as text, about every 5 minutes. */
  private timeTable(series: Series[], times: string[], digits: number): TableData {
    const every = Math.max(1, Math.ceil(times.length / 12));
    return { head: ['Time', ...series.map(s => s.name)], rows: times.flatMap((t, i) => ((times.length - 1 - i) % every ? [] : [[clock(t), ...series.map(s => { const v = s.values[i]; return v === null || v === undefined ? '-' : format(v, digits); })]])) };
  }
  protected readonly tables = computed(() => ({
    traffic: this.timeTable(this.traffic(), this.times(), 0),
    access: this.timeTable(this.access(), this.times(), 2),
    layers: this.timeTable(this.deviceLayers(), this.siteTimes(), 0),
    devices: { head: ['Site', 'Devices'], rows: this.devices().map(d => [d.name, d.value]) },
    load: { head: ['Site', 'Download %', 'Upload %'], rows: this.load().map(r => [r.label, ...r.values.map(v => format(v, 0))]) },
    causes: { head: ['Cause', 'Alarms'], rows: this.causes().map(c => [c.name, c.value]) },
    heat: { head: ['Site', ...this.heat().columns], rows: this.heat().rows.map(r => [r.name, ...r.values.map(v => (v === null ? '-' : format(v, 1)))]) }
  }));

  ngOnInit(): void {
    this.api.catalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: catalog => {
        this.catalog.set(catalog);
        this.loadingKpis.set(false);
      },
      error: () => this.loadingKpis.set(false)
    });
    timer(0, 30000)
      .pipe(switchMap(() => this.alarmData.alarms('history').pipe(catchError(() => of(null)))), takeUntilDestroyed(this.destroyRef))
      .subscribe(list => { if (list) this.cleared.set(list); });
    // Charts change slowly, so they refresh every 15 seconds. The numbers above them are live.
    timer(0, 15000)
      .pipe(
        switchMap(() => forkJoin([this.api.history('all', 60), historyBySite(this.api, 60)]).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(result => {
        if (!result) return;
        this.history.set(result[0]);
        this.bySite.set(result[1]);
      });
  }

  protected retry(): void {
    this.live.start();
  }
}
