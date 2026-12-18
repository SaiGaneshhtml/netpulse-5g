import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { HistoryPoint, KpiInfo } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  catalog(): Observable<KpiInfo[]> {
    return this.http.get<KpiInfo[]>('/api/kpis/catalog');
  }

  history(site: string, minutes: number): Observable<HistoryPoint[]> {
    return this.http.get<HistoryPoint[]>('/api/kpis/history', { params: { site, minutes } });
  }
}
