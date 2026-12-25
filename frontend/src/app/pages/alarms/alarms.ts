import { DatePipe } from '@angular/common';
import { Component, Injector, DestroyRef, OnInit, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, forkJoin, of, switchMap, timer } from 'rxjs';
import { AuthService, messageOf } from '../../core/auth.service';
import { DataService } from '../../core/data.service';
import { LiveService } from '../../core/live.service';
import { Alarm, Status } from '../../core/models';
import { byHalfHour, byKind, bySite, recent } from '../../core/alarm-stats';
import { DATA_LABEL, LIVE, siteName } from '../../core/sites';
import { Bars } from '../../ui/charts/bars';
import { ChartCard } from '../../ui/charts/chart-card';
import { Donut } from '../../ui/charts/donut';
import { Ranks } from '../../ui/charts/ranks';
import { Count } from '../../ui/count';
import { StatusLabel } from '../../ui/status-label';
import { FaultPanel } from './fault-panel';

@Component({
  selector: 'app-alarms',
  imports: [DatePipe, RouterLink, Bars, ChartCard, Count, Donut, Ranks, StatusLabel, FaultPanel],
  styleUrl: './alarms.css',
  templateUrl: './alarms.html'
})
export class Alarms implements OnInit {
  protected readonly dataLabel = DATA_LABEL;
  protected readonly realData = LIVE;
  private readonly data = inject(DataService);
  private readonly live = inject(LiveService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly auth = inject(AuthService);
  private readonly panel = viewChild(FaultPanel);

  /** Picked with ?alarm= so Overview can link to one alarm. */
  readonly alarm = input<string | undefined>();

  protected readonly tab = signal<'active' | 'history'>('active');
  protected readonly severity = signal<'all' | 'critical' | 'major'>('all');
  protected readonly alarms = signal<Alarm[]>([]);
  /** Open and cleared alarms together, for the charts. */
  private readonly everything = signal<Alarm[] | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly error = signal('');
  protected readonly busyId = signal('');
  protected readonly downloading = signal(false);
  private readonly refresh = signal(0);

  /** Friendly names for what an alarm points at (a server, a radio or a site). */
  private readonly names = signal(new Map<string, string>());

  protected readonly rows = computed(() => {
    // "Now" is the server's clock from the live feed, so the text only changes when new data arrives.
    const live = this.live.data();
    const now = live ? Date.parse(live.time) : 0;
    return this.alarms()
      .filter(a => this.severity() === 'all' || a.severity === this.severity())
      .sort((a, b) => b.raisedAt.localeCompare(a.raisedAt))
      .map(a => ({ ...a, site: siteName(a.siteId), targetName: this.names().get(a.target) ?? a.target, status: (a.severity === 'critical' ? 'critical' : 'warning') as Status,
        duration: this.age(a.raisedAt, a.clearedAt ?? (now ? new Date(now).toISOString() : a.raisedAt)) }));
  });
  protected readonly counts = computed(() => ({
    critical: this.alarms().filter(a => a.severity === 'critical').length,
    major: this.alarms().filter(a => a.severity === 'major').length,
    acknowledged: this.alarms().filter(a => a.acknowledgedBy).length
  }));

  protected readonly charts = computed(() => {
    const all = this.everything();
    if (!all) return null;
    const now = Date.parse(this.live.data()?.time ?? '') || Date.now();
    const last = recent(all, now, 6);
    const times = byHalfHour(last, now), kinds = byKind(last), sites = bySite(last);
    return {
      total: last.length, times, kinds, sites,
      timeTable: { head: ['Half hour from', 'Critical', 'Major'], rows: times.map(t => [t.label, ...t.values]) },
      kindTable: { head: ['Cause', 'Alarms'], rows: kinds.map(k => [k.name, k.value]) },
      siteTable: { head: ['Site', 'Alarms'], rows: sites.map(s => [s.name, s.value]) }
    };
  });
  protected readonly severities = [{ name: 'Critical', color: 'var(--crit-fill)' }, { name: 'Major', color: 'var(--warn-fill)' }];

  constructor() {
    // A deep link from Overview may point at a cleared alarm, so look in history when it is not active.
    effect(() => {
      const id = this.alarm();
      if (id && !this.loading() && this.tab() === 'active' && !this.alarms().some(a => a.id === id)) this.tab.set('history');
    });
  }

  ngOnInit(): void {
    this.data.hardware().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: h => this.names.set(new Map([...h.sites, ...h.servers, ...h.radios].map(x => [x.id, x.name] as [string, string]))),
      error: () => undefined
    });
    timer(0, 15000)
      .pipe(switchMap(() => forkJoin([this.data.alarms('active'), this.data.alarms('history')]).pipe(catchError(() => of(null)))), takeUntilDestroyed(this.destroyRef))
      .subscribe(lists => { if (lists) this.everything.set(lists.flat()); });
    // Refetch when the tab changes, after an action, and on every live update (every 5 seconds).
    combineLatest([toObservable(this.tab, { injector: this.injector }), toObservable(this.refresh, { injector: this.injector }), toObservable(this.live.data, { injector: this.injector })])
      .pipe(
        switchMap(([tab]) => this.data.alarms(tab).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(list => {
        this.loading.set(false);
        if (list) { this.alarms.set(list); this.failed.set(false); } else this.failed.set(true);
        this.panel()?.reload();
      });
  }

  protected setTab(tab: 'active' | 'history'): void {
    this.loading.set(true);
    this.alarms.set([]);
    this.tab.set(tab);
  }

  protected reload(): void { this.refresh.update(n => n + 1); }

  protected acknowledge(alarm: Alarm): void {
    this.busyId.set(alarm.id);
    this.error.set('');
    this.data.acknowledge(alarm.id).subscribe({
      next: () => { this.busyId.set(''); this.reload(); },
      error: (e: unknown) => { this.busyId.set(''); this.error.set(messageOf(e)); }
    });
  }

  protected async download(): Promise<void> {
    this.downloading.set(true);
    this.error.set('');
    try { await this.data.download('/api/export/alarms.csv'); } catch { this.error.set('The download did not work. Please try again.'); } finally { this.downloading.set(false); }
  }

  private age(iso: string, to: string): string {
    const secs = Math.max(0, Math.round((Date.parse(to) - Date.parse(iso)) / 1000));
    return secs < 60 ? `${secs}s` : secs < 3600 ? `${Math.floor(secs / 60)} min` : `${Math.floor(secs / 3600)} h ${Math.floor((secs % 3600) / 60)} min`;
  }
}
