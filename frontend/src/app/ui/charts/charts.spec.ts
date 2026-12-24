import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { byHalfHour, byKind, recent } from '../../core/alarm-stats';
import { Alarm } from '../../core/models';
import { Bars } from './bars';
import { Donut } from './donut';
import { Ranks } from './ranks';
import { Series, niceTicks } from './scale';
import { Trend } from './trend';

@Component({
  imports: [Bars, Donut, Ranks, Trend],
  template: `
    <app-trend [series]="lines()" [times]="times" unit="%" [digits]="1" [focus]="true" name="Rates" />
    <app-donut [slices]="slices" label="devices" name="Share" />
    <app-bars [rows]="rows" [series]="[{ name: 'Load', color: 'red' }]" unit="%" [limit]="{ name: 'Warning', value: 75 }" name="Load" />
    <app-ranks [items]="slices" />
  `
})
class Host {
  times = Array.from({ length: 20 }, (_, i) => new Date(2026, 0, 1, 10, i).toISOString());
  lines = signal<Series[]>([
    { name: 'One', color: 'red', values: this.times.map((_, i) => (i === 5 ? 0 : 99 + (i % 3) / 10)) },
    { name: 'Two', color: 'blue', values: this.times.map((_, i) => 98 + (i % 2) / 10) },
    { name: 'Three', color: 'green', values: this.times.map(() => null) }
  ]);
  slices = [{ name: 'East', color: 'red', value: 30 }, { name: 'North', color: 'blue', value: 90 }];
  rows = [{ label: 'North', values: [40] }, { label: 'East', values: [60] }];
}

const alarm = (over: Partial<Alarm>): Alarm => ({ id: 'a', severity: 'critical', problem: 'Radio unit unreachable', target: 'radio-1', siteId: 'site-1', raisedAt: '2026-01-01T10:10:00.000Z', clearedAt: null, acknowledgedBy: null, ...over });

describe('niceTicks', () => {
  it('gives round steps that cover the range', () => {
    expect(niceTicks(0, 3180)).toEqual([0, 1000, 2000, 3000, 4000]);
    const ticks = niceTicks(97.8, 99.6);
    expect(ticks[0]).toBeLessThanOrEqual(97.8);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(99.6);
  });
  it('copes with a flat line', () => expect(niceTicks(5, 5).length).toBeGreaterThan(1));
});

describe('charts', () => {
  function setup() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('draws one line per series and says how far a short outage went', () => {
    const { el } = setup();
    expect(el.querySelectorAll('app-trend path.line').length).toBe(3);
    expect(el.querySelector('app-trend .beyond')?.textContent).toContain('down to 0.0%');
    expect(el.querySelector('app-trend [role=img]')?.getAttribute('aria-label')).toContain('Three now No data');
  });

  it('hides a line when its name is clicked, but never the last one', () => {
    const { f, el } = setup();
    const names = [...el.querySelectorAll<HTMLButtonElement>('app-trend .legend button')];
    names.forEach(b => b.click());
    f.detectChanges();
    expect(el.querySelectorAll('app-trend path.line').length).toBe(1);
    names[0].click();
    f.detectChanges();
    expect(el.querySelectorAll('app-trend path.line').length).toBe(2);
  });

  it('reads every line at one moment with the arrow keys', () => {
    const { f, el } = setup();
    el.querySelector('app-trend .plot')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    f.detectChanges();
    const rows = [...el.querySelectorAll('app-trend .tip .row')].map(r => r.textContent?.trim());
    expect(rows).toEqual(['One99.1%', 'Two98.1%']);
  });

  it('writes each share as a number and a percentage', () => {
    const { el } = setup();
    expect([...el.querySelectorAll('app-donut li')].map(l => l.textContent?.trim())).toEqual(['East3025%', 'North9075%']);
    expect(el.querySelector('app-donut .middle strong')?.textContent).toBe('120');
  });

  it('sizes columns against the scale, and marks the limit', () => {
    const { el } = setup();
    const heights = [...el.querySelectorAll<HTMLElement>('app-bars .bar')].map(b => parseFloat(b.style.height));
    expect(heights[1] / heights[0]).toBeCloseTo(1.5);
    expect(el.querySelector('app-bars .legend')?.textContent).toContain('Warning 75%');
  });

  it('ranks the largest first', () => {
    expect([...setup().el.querySelectorAll('app-ranks .name')].map(n => n.textContent)).toEqual(['North', 'East']);
  });
});

describe('alarm statistics', () => {
  const now = Date.parse('2026-01-01T10:15:00.000Z');
  const list = [alarm({}), alarm({ problem: 'High PRB utilisation', severity: 'major', raisedAt: '2026-01-01T09:50:00.000Z' }), alarm({ problem: 'Something new' }), alarm({ raisedAt: '2026-01-01T01:00:00.000Z' })];

  it('keeps only the chosen hours', () => expect(recent(list, now, 6).length).toBe(3));
  it('counts by cause and puts unknown ones in Other', () => {
    expect(byKind(recent(list, now, 6)).map(k => k.value)).toEqual([0, 1, 1, 1]);
  });
  it('counts by half hour and severity without losing any', () => {
    const rows = byHalfHour(recent(list, now, 6), now);
    expect(rows.length).toBe(12);
    expect(rows.at(-1)?.values).toEqual([2, 0]);
    expect(rows.at(-2)?.values).toEqual([0, 1]);
  });
});
