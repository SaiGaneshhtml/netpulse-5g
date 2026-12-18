import { KpiInfo, Status } from './models';

/** Compares a value with the KPI's limits. KPIs without limits have no status. */
export function kpiStatus(kpi: KpiInfo, value: number | null): Status | null {
  if (value === null || kpi.bad === null) return null;
  const past = (limit: number | null) => limit !== null && (kpi.bad === 'low' ? value < limit : value > limit);
  return past(kpi.critical) ? 'critical' : past(kpi.warning) ? 'warning' : 'healthy';
}

export function kpiText(kpi: KpiInfo, value: number | null): string {
  if (value === null) return 'Not available';
  const digits = kpi.unit === '%' ? 2 : kpi.unit === 'ms' ? 1 : 0;
  return value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
