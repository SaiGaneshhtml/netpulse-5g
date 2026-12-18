import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { KpiInfo } from '../../core/models';
import { TourService } from '../../core/tour.service';
import { StatusLabel } from '../../ui/status-label';

@Component({
  selector: 'app-guide',
  imports: [RouterLink, StatusLabel],
  styleUrl: './guide.css',
  templateUrl: './guide.html'
})
export class Guide implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly tour = inject(TourService);
  protected readonly auth = inject(AuthService);
  protected readonly kpis = signal<KpiInfo[]>([]);

  protected readonly steps = [
    { title: 'Check the Overview', text: 'One look tells you if the network is fine. Red or amber means something needs attention.', path: '/overview', cta: 'Open Overview' },
    { title: 'Open a KPI', text: 'Click any tile to see its full graph, with the limits that separate healthy from bad.', path: '/kpis', cta: 'Open KPIs' },
    { title: 'Find the cause in Alarms', text: 'Alarms say what broke and where. They clear by themselves when the fault ends.', path: '/alarms', cta: 'Open Alarms' },
    { title: 'Look at the equipment', text: 'The map and server bars show which machine is hot or busy.', path: '/inventory', cta: 'Open Inventory' }
  ];

  ngOnInit(): void {
    this.api.catalog().subscribe({ next: k => this.kpis.set(k), error: () => undefined });
  }

  protected groups(): { name: string; items: KpiInfo[] }[] {
    const map = new Map<string, KpiInfo[]>();
    for (const k of this.kpis()) map.set(k.group, [...(map.get(k.group) ?? []), k]);
    return [...map].map(([name, items]) => ({ name, items }));
  }
}
