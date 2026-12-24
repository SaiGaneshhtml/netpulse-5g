import { Alarm } from './models';
import { SITES, siteShort } from './sites';
import { BarRow, Slice } from '../ui/charts/scale';

const HOUR = 3_600_000;
/** Each kind of problem keeps its colour everywhere. */
const KINDS: [problem: string, name: string, color: string][] = [
  ['Server temperature too high', 'Server too hot', 'var(--s2)'],
  ['Radio unit unreachable', 'Radio went silent', 'var(--s1)'],
  ['High PRB utilisation', 'Too many users', 'var(--s4)']
];

export const recent = (alarms: Alarm[], now: number, hours: number): Alarm[] => alarms.filter(a => Date.parse(a.raisedAt) > now - hours * HOUR);

export function byKind(alarms: Alarm[]): Slice[] {
  const slices = KINDS.map(([problem, name, color]) => ({ name, color, value: alarms.filter(a => a.problem === problem).length }));
  const other = alarms.length - slices.reduce((sum, s) => sum + s.value, 0);
  return other ? [...slices, { name: 'Other', color: 'var(--s5)', value: other }] : slices;
}

export const bySite = (alarms: Alarm[]): Slice[] => SITES.map(s => ({ name: siteShort(s.id), color: s.color, value: alarms.filter(a => a.siteId === s.id).length }));

/** Critical and major alarms in half-hour steps, oldest first. */
export function byHalfHour(alarms: Alarm[], now: number, hours = 6): BarRow[] {
  const step = HOUR / 2;
  const end = Math.ceil(now / step) * step;
  const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return Array.from({ length: hours * 2 }, (_, i) => {
    const from = end - (hours * 2 - i) * step;
    const mine = alarms.filter(a => { const t = Date.parse(a.raisedAt); return t >= from && t < from + step; });
    return { label: clock(from), title: `${clock(from)} to ${clock(from + step)}`, values: ['critical', 'major'].map(sev => mine.filter(a => a.severity === sev).length) };
  });
}
