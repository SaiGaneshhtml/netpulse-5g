import { DecimalPipe } from '@angular/common';
import { Component, Injector, DestroyRef, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, of, switchMap, tap, timer } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { DataService } from '../../core/data.service';
import { kpiStatus, kpiText } from '../../core/kpi';
import { HistoryPoint, KpiInfo } from '../../core/models';
import { DATA_LABEL, LIVE, SITES as PLACES, historyBySite, latestOf, siteShort, valuesOf } from '../../core/sites';
import { ChartCard } from '../../ui/charts/chart-card';
import { Ranks } from '../../ui/charts/ranks';
import { Series, Slice, TableData, format } from '../../ui/charts/scale';
import { Trend } from '../../ui/charts/trend';
import { Count } from '../../ui/count';
import { LineChart } from '../../ui/line-chart';
import { Sparkline } from '../../ui/sparkline';
import { StatusLabel } from '../../ui/status-label';

const SITES = [['all', 'All sites'], ...PLACES.map(p => [p.id, p.name])];
const RANGES = [[15, '15 min'], [60, '1 hour'], [360, '6 hours']] as const;

@Component({
  selector: 'app-kpis',
  imports: [DecimalPipe, RouterLink, ChartCard, Count, LineChart, Ranks, Sparkline, StatusLabel, Trend],
  styleUrl: './kpis.css',
  templateUrl: './kpis.html'
})
export class Kpis implements OnInit {
  protected readonly dataLabel = DATA_LABEL;
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly auth = inject(AuthService);

  /** Picked with ?kpi= so Overview tiles can link straight to one KPI. */
  readonly kpi = input<string | undefined>();

  protected readonly sites = SITES;
  protected readonly ranges = RANGES;
  protected readonly site = signal('all');
  protected readonly minutes = signal<number>(60);
  protected readonly group = signal('All');
  protected readonly catalog = signal<KpiInfo[]>([]);
  protected readonly points = signal<HistoryPoint[]>([]);
  private readonly places = signal<HistoryPoint[][]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly downloading = signal(false);
  protected readonly downloadError = signal('');
  private scrolled = false;

  protected readonly groups = computed(() => ['All', ...new Set(this.catalog().map(k => k.group))]);
  protected readonly selectedId = computed(() => this.kpi() ?? (LIVE ? 'registration_success' : this.catalog()[0]?.id) ?? '');
  protected readonly cards = computed(() => this.catalog().filter(k => this.group() === 'All' || k.group === this.group()).map(info => this.build(info)));
  protected readonly spotlight = computed(() => {
    const info = this.catalog().find(k => k.id === this.selectedId());
    return info ? this.build(info) : null;
  });

  /** The chosen KPI at every site: a line each, and a ranking of the newest values. */
  protected readonly compare = computed(() => {
    if (LIVE) return null; // One real site, so there is nothing to compare.
    const info = this.catalog().find(k => k.id === this.selectedId());
    const lists = this.places();
    if (!info || !lists.length) return null;
    const digits = info.unit === '%' ? 2 : info.unit === 'ms' ? 1 : 0;
    const series: Series[] = PLACES.map((p, i) => ({ name: siteShort(p.id), color: p.color, values: valuesOf(lists[i] ?? [], info.id) }));
    const now: Slice[] = PLACES.map((p, i) => ({ name: siteShort(p.id), color: p.color, value: latestOf(lists[i] ?? [], info.id) ?? 0 }));
    const times = lists[0].map(p => p.time);
    const every = Math.max(1, Math.ceil(times.length / 12));
    const table: TableData = {
      head: ['Time', ...series.map(s => s.name)],
      rows: times.flatMap((t, i) => ((times.length - 1 - i) % every ? [] : [[new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), ...series.map(s => (s.values[i] === null ? '-' : format(s.values[i]!, digits)))]]))
    };
    return { info, digits, series, now, times, table, ranks: { head: ['Site', info.unit], rows: now.map(n => [n.name, format(n.value, digits)]) } };
  });

  constructor() {
    // Group chips follow the KPI that was picked, so a link from Overview never lands on a hidden card.
    effect(() => {
      const info = this.catalog().find(k => k.id === this.selectedId());
      if (info && this.group() !== 'All' && info.group !== this.group()) this.group.set(info.group);
    });
  }

  ngOnInit(): void {
    this.watchSites();
    this.api.catalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: c => this.catalog.set(c), error: () => this.failed.set(true) });
    combineLatest([toObservable(this.site, { injector: this.injector }), toObservable(this.minutes, { injector: this.injector })])
      .pipe(
        tap(() => this.loading.set(true)),
        // Numbers refresh with the live feed, every 5 seconds.
        switchMap(([site, minutes]) => timer(0, 5000).pipe(switchMap(() => this.api.history(site, minutes).pipe(catchError(() => of(null)))))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(points => {
        this.loading.set(false);
        if (!this.scrolled && this.kpi()) { this.scrolled = true; setTimeout(() => document.getElementById('spotlight')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 150); }
        if (points) { this.points.set(points); this.failed.set(false); } else if (!this.points().length) this.failed.set(true);
      });
  }

  /** Site lines need five requests, so they refresh a little slower than the big chart. */
  private watchSites(): void {
    toObservable(this.minutes, { injector: this.injector })
      .pipe(
        switchMap(minutes => timer(0, 15000).pipe(switchMap(() => historyBySite(this.api, minutes).pipe(catchError(() => of(null)))))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(lists => { if (lists) this.places.set(lists); });
  }

  private build(info: KpiInfo) {
    const series = this.points().map(p => ({ time: p.time, value: p.values[info.id] ?? null }));
    const values = series.map(s => s.value).filter((v): v is number => v !== null);
    const now = values.at(-1) ?? null;
    const first = values[0] ?? null;
    const change = now !== null && first ? ((now - first) / Math.abs(first)) * 100 : null;
    return {
      info, series, values, now,
      text: kpiText(info, now),
      digits: info.unit === '%' ? 2 : info.unit === 'ms' ? 1 : 0,
      status: kpiStatus(info, now),
      change,
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
      avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
    };
  }

  protected pick(id: string): void {
    void this.router.navigate([], { queryParams: { kpi: id }, queryParamsHandling: 'merge', replaceUrl: true });
    document.getElementById('spotlight')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  protected limitText(info: KpiInfo): string {
    if (info.bad === null || (info.warning === null && info.critical === null)) return 'No fixed limits. This is a volume, so it is shown for context.';
    const word = info.bad === 'low' ? 'below' : 'above';
    return `Warning ${word} ${info.warning}${info.unit === '%' ? '%' : ' ' + info.unit}, critical ${word} ${info.critical}${info.unit === '%' ? '%' : ' ' + info.unit}.`;
  }

  protected async download(): Promise<void> {
    this.downloading.set(true);
    this.downloadError.set('');
    try {
      await this.data.download(`/api/export/kpis.csv?site=${this.site()}&minutes=${this.minutes()}`);
    } catch {
      this.downloadError.set('The download did not work. Please try again.');
    } finally {
      this.downloading.set(false);
    }
  }
}
