import { KPIS, Kpi } from '../sim/catalog';
import { Fault, FaultType, NetworkSource } from '../sim/types';
import { searchNotes } from './guide';

/** What a fix does, in words. The AI never writes these: code picks one from the kind of fault. */
const FIXES: Record<FaultType, (target: string) => string> = {
  server_overheat: target => `Restart the server ${target}`,
  radio_down: target => `Restart the radio ${target}`,
  high_load: target => `Move traffic from ${target} to its neighbours`
};

/** The number that shows best whether a fault is over. */
export const KEY_KPI: Record<FaultType, string> = { server_overheat: 'latency', radio_down: 'availability', high_load: 'prb_dl' };

export interface Fix { id: string; label: string }

/** The pages a visitor can be sent to. The AI picks one by name, and code makes the button. */
const PAGES = { overview: 'Overview', kpis: 'KPIs', alarms: 'Alarms', inventory: 'Inventory', guide: 'Guide' };

export interface Page { path: string; label: string }

export interface ToolResult { step: string; data: unknown; fix?: Fix; page?: Page }

/** Nobody says "307.31 devices". Devices and sessions are whole numbers. */
const whole = (kpiId: string, value: number | null) => (value !== null && (kpiId === 'active_ues' || kpiId === 'pdu_sessions') ? Math.round(value) : value);
const round = (value: number) => Math.round(value * 100) / 100;

export function kpiState(kpi: Kpi, value: number | null): 'ok' | 'warning' | 'critical' | 'no limit' {
  if (!kpi.bad || kpi.warning === null || kpi.critical === null || value === null) return 'no limit';
  const past = (limit: number) => (kpi.bad === 'low' ? value < limit : value > limit);
  return past(kpi.critical) ? 'critical' : past(kpi.warning) ? 'warning' : 'ok';
}

/** The only view the agent has of the network. Everything here reads; suggest_fix only prepares a button. */
export class NetworkTools {
  constructor(private source: NetworkSource) {}

  site(name: unknown) {
    const wanted = String(name ?? '').toLowerCase().replace(/^demo\s+/, '').trim();
    return wanted ? this.source.sites().find(s => s.id === wanted || s.name.toLowerCase().endsWith(wanted)) : undefined;
  }

  kpi(name: unknown): Kpi | undefined {
    const wanted = String(name ?? '').toLowerCase().trim();
    return KPIS.find(k => k.id === wanted || k.name.toLowerCase() === wanted);
  }

  /** The name people see for a server, radio or site id. */
  nameOf(id: string): string {
    const { servers, radios } = this.source.hardware();
    return [...servers, ...radios, ...this.source.sites()].find(x => x.id === id)?.name ?? id;
  }

  alarms() {
    const now = this.source.latest().time;
    return this.source.alarms().filter(a => !a.clearedAt).map(a => ({
      problem: a.problem, severity: a.severity, target: this.nameOf(a.target), site: this.nameOf(a.siteId), minutesAgo: Math.max(0, Math.round((now - Date.parse(a.raisedAt)) / 60_000))
    }));
  }

  /** The active fault behind a server, radio or site name. */
  fault(name: unknown): Fault | undefined {
    const wanted = String(name ?? '').toLowerCase().trim();
    const site = this.site(wanted);
    return this.source.faults().find(f => f.target === wanted || this.nameOf(f.target).toLowerCase() === wanted || (site && this.siteOf(f) === site.id));
  }

  siteOf(fault: Fault): string {
    const { servers, radios } = this.source.hardware();
    return [...servers, ...radios].find(h => h.id === fault.target)?.siteId ?? fault.target;
  }

  fixFor(fault: Fault): Fix {
    return { id: fault.id, label: FIXES[fault.type](this.nameOf(fault.target)) };
  }

  value(siteId: string, kpiId: string): number | null {
    return whole(kpiId, this.source.latest().sites[siteId]?.[kpiId] ?? null);
  }

  run(name: string, args: Record<string, unknown>): ToolResult {
    switch (name) {
      case 'look_at_site': return this.oneSite(args.site);
      case 'look_at_kpi': return this.oneKpi(args.kpi, args.minutes);
      case 'read_guide': return this.guide(args.question);
      case 'suggest_fix': return this.suggest(args.target);
      case 'show_page': return this.page(args.page);
      default: return { step: 'Asked for a tool that does not exist', data: { error: 'There is no such tool.' } };
    }
  }

  network(): ToolResult {
    const alarms = this.alarms();
    return {
      step: 'Looked at all sites and alarms',
      data: { sites: this.source.sites().map(s => ({ name: s.name, status: s.status })), activeAlarmCount: alarms.length, activeAlarms: alarms }
    };
  }

  private oneSite(name: unknown): ToolResult {
    const site = this.site(name);
    if (!site) return { step: 'Looked for a site that does not exist', data: { error: `Unknown site. The sites are: ${this.source.sites().map(s => s.name).join(', ')}` } };
    const { servers, radios } = this.source.hardware();
    return {
      step: `Read the KPIs and equipment of ${site.name}`,
      data: {
        site: site.name, status: site.status,
        alarms: this.alarms().filter(a => a.site === site.name),
        servers: servers.filter(s => s.siteId === site.id).map(({ name, state, status, cpu, memory, temperature }) => ({ name, state, status, cpuPercent: cpu, memoryPercent: memory, temperatureC: temperature })),
        radios: radios.filter(r => r.siteId === site.id).map(({ name, online, status }) => ({ name, onAir: online, status })),
        kpis: KPIS.map(k => ({ name: k.name, now: this.value(site.id, k.id), unit: k.unit, state: kpiState(k, this.value(site.id, k.id)), usual: this.usual(site.id, k.id) }))
      }
    };
  }

  /** The middle value of the last hour, so one short fault does not change it much. */
  private usual(siteId: string, kpiId: string): number | null {
    const values = this.source.history(60).map(s => s.sites[siteId]?.[kpiId]).filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
    return values.length ? whole(kpiId, round(values[Math.floor(values.length / 2)])) : null;
  }

  private oneKpi(name: unknown, minutes: unknown): ToolResult {
    const kpi = this.kpi(name);
    if (!kpi) return { step: 'Looked for a KPI that does not exist', data: { error: `Unknown KPI. The KPIs are: ${KPIS.map(k => k.id).join(', ')}` } };
    const range = [15, 60, 360].includes(Number(minutes)) ? Number(minutes) : 60;
    const samples = this.source.history(range);
    return {
      step: `Compared ${kpi.name} across the sites`,
      data: {
        kpi: kpi.name, unit: kpi.unit, meaning: kpi.explanation, lastMinutes: range, warningLimit: kpi.warning, criticalLimit: kpi.critical, badWhen: kpi.bad ?? 'no limit',
        sites: this.source.sites().map(site => {
          const values = samples.map(s => s.sites[site.id]?.[kpi.id]).filter((v): v is number => typeof v === 'number');
          const now = this.value(site.id, kpi.id);
          return { site: site.name, now, state: kpiState(kpi, now), lowest: values.length ? whole(kpi.id, Math.min(...values)) : null, highest: values.length ? whole(kpi.id, Math.max(...values)) : null, usual: this.usual(site.id, kpi.id) };
        })
      }
    };
  }

  private guide(question: unknown): ToolResult {
    const notes = searchNotes(String(question ?? ''));
    return { step: notes.length ? `Read the guide: ${notes.map(n => n.title).join(', ')}` : 'Searched the guide', data: notes.length ? notes.map(({ title, text }) => ({ title, text })) : { nothingFound: true } };
  }

  private page(name: unknown): ToolResult {
    const id = String(name ?? '').toLowerCase().trim();
    if (!Object.hasOwn(PAGES, id)) return { step: 'Looked for a page that does not exist', data: { error: `The pages are: ${Object.keys(PAGES).join(', ')}` } };
    const label = PAGES[id as keyof typeof PAGES];
    return { step: `Found the ${label} page`, data: { button: `Open ${label}`, note: 'The person sees this button now. Nothing is open until they press it, so do not say that you opened it.' }, page: { path: `/${id}`, label: `Open ${label}` } };
  }

  private suggest(target: unknown): ToolResult {
    const fault = this.fault(target);
    if (!fault) return { step: 'Looked for a fix', data: { error: 'Nothing is broken there right now, so there is nothing to fix.' } };
    const fix = this.fixFor(fault);
    return { step: 'Prepared a fix', data: { button: fix.label, note: 'The person sees a button now. Nothing is fixed until they press it.' }, fix };
  }
}
