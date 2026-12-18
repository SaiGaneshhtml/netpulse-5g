import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap, timer } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { kpiStatus, kpiText } from '../../core/kpi';
import { LiveService } from '../../core/live.service';
import { HistoryPoint, KpiInfo, Status } from '../../core/models';
import { Count } from '../../ui/count';
import { Sparkline } from '../../ui/sparkline';
import { StatusLabel } from '../../ui/status-label';

export const KEY_KPIS = ['registration_success', 'pdu_success', 'dl_throughput', 'active_ues', 'latency', 'availability'];

@Component({
  selector: 'app-overview',
  imports: [DatePipe, RouterLink, Count, Sparkline, StatusLabel],
  styleUrl: './overview.css',
  templateUrl: './overview.html'
})
export class Overview implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly live = inject(LiveService);

  private readonly catalog = signal<KpiInfo[]>([]);
  private readonly history = signal<HistoryPoint[]>([]);

  protected readonly data = this.live.data;
  protected readonly loadingKpis = signal(true);

  protected readonly sites = computed(() => {
    const data = this.data();
    if (!data) return [];
    return data.sites.map(site => ({ ...site, alarms: data.alarms.filter(a => a.siteId === site.id).length }));
  });

  protected readonly headline = computed(() => {
    const sites = this.sites();
    const critical = sites.filter(s => s.status === 'critical').length;
    const warning = sites.filter(s => s.status === 'warning').length;
    if (critical) return `${critical} of ${sites.length} sites need attention now`;
    if (warning) return `${warning} of ${sites.length} sites have a warning`;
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

  ngOnInit(): void {
    this.api.catalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: catalog => {
        this.catalog.set(catalog);
        this.loadingKpis.set(false);
      },
      error: () => this.loadingKpis.set(false)
    });
    // Trends change slowly, so they refresh every 15 seconds. The numbers above them are live.
    timer(0, 15000)
      .pipe(
        switchMap(() => this.api.history('all', 60).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(points => {
        if (points) this.history.set(points);
      });
  }

  protected retry(): void {
    this.live.start();
  }
}
