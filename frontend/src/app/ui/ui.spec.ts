import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Count } from './count';
import { LineChart } from './line-chart';

@Component({ imports: [Count, LineChart], template: `<app-count [value]="v()" [digits]="1" /><app-line-chart [points]="pts" unit="ms" [warning]="20" name="Latency" />` })
class Host {
  v = signal<number | null>(41);
  pts = [10, 12, 15, 11, 30].map((value, i) => ({ time: new Date(2026, 0, 1, 10, i).toISOString(), value }));
}

describe('Count and LineChart', () => {
  function setup() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('shows the first value at once, with the chosen decimals', () => {
    expect(setup().el.querySelector('app-count')?.textContent).toBe('41.0');
  });

  it('says "Not available" when there is no value', async () => {
    const { f, el } = setup();
    f.componentInstance.v.set(null);
    f.detectChanges();
    await f.whenStable();
    expect(el.querySelector('app-count')?.textContent).toBe('Not available');
  });

  it('describes the chart in words for screen readers, and draws the line and the warning limit', () => {
    const { el } = setup();
    const chart = el.querySelector('[role=img]')!;
    expect(chart.getAttribute('aria-label')).toContain('Latency, now 30');
    expect(chart.getAttribute('aria-label')).toContain('lowest 10');
    expect(el.querySelector('path.line')?.getAttribute('d')).toMatch(/^M/);
    expect(el.querySelector('.limit-label.warning')?.textContent).toContain('warning 20');
  });

  it('reads out a point with the arrow keys', () => {
    const { f, el } = setup();
    const chart = el.querySelector('.wrap') as HTMLElement;
    chart.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    f.detectChanges();
    expect(el.querySelector('.tip')?.textContent).toContain('11.0 ms');
  });
});
