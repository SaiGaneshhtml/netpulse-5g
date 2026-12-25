import { Observable, forkJoin } from 'rxjs';
import { HistoryPoint } from './models';

declare global {
  interface Window { __NETPULSE__?: { apiUrl?: string; liveSite?: string } }
}

/** The name of the real Open5GS site, or empty when the simulator is used. Set with LIVE_SITE_NAME, see docs/OPEN5GS.md. */
const liveSite = (typeof window === 'undefined' ? '' : window.__NETPULSE__?.liveSite ?? '').trim();
export const LIVE = liveSite !== '';
export const DATA_LABEL = LIVE ? 'Live data' : 'Demo data';

export interface Place { id: string; name: string; color: string }

const DEMO_SITES: Place[] = [
  { id: 'site-1', name: 'Demo North', color: 'var(--s1)' },
  { id: 'site-2', name: 'Demo East', color: 'var(--s2)' },
  { id: 'site-3', name: 'Demo Central', color: 'var(--s3)' },
  { id: 'site-4', name: 'Demo South', color: 'var(--s4)' },
  { id: 'site-5', name: 'Demo West', color: 'var(--s5)' }
];

/** The sites on screen. A site keeps its colour on every chart in the app. */
export const SITES: Place[] = LIVE ? [{ id: 'open5gs', name: liveSite, color: 'var(--s1)' }] : DEMO_SITES;

export const siteName = (id: string): string => SITES.find(s => s.id === id)?.name ?? id;
export const siteShort = (id: string): string => siteName(id).replace('Demo ', '');

interface HistoryApi { history(site: string, minutes: number): Observable<HistoryPoint[]> }

/** History of each site, in the same order as SITES. */
export function historyBySite(api: HistoryApi, minutes: number): Observable<HistoryPoint[][]> {
  return forkJoin(SITES.map(s => api.history(s.id, minutes)));
}

/** One KPI as a plain list of values. */
export const valuesOf = (points: HistoryPoint[], kpi: string): (number | null)[] => points.map(p => p.values[kpi] ?? null);
/** The newest value that is not missing. */
export const latestOf = (points: HistoryPoint[], kpi: string): number | null => points.at(-1)?.values[kpi] ?? null;
