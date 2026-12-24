import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

export interface ChartPoint { time: string; value: number | null }

/** A line chart that draws itself in, shows limit lines, and reads out a value when you hover or press arrow keys. */
@Component({
  selector: 'app-line-chart',
  imports: [DatePipe],
  template: `
    <div class="wrap" [style.height.rem]="height()" tabindex="0" role="img" [attr.aria-label]="summary()"
      (pointermove)="move($event)" (pointerleave)="hover.set(null)" (keydown)="key($event)" (blur)="hover.set(null)">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--chart)" stop-opacity="0.32" />
            <stop offset="1" stop-color="var(--chart)" stop-opacity="0" />
          </linearGradient>
        </defs>
        @for (g of grid; track g) { <line x1="0" x2="100" [attr.y1]="g" [attr.y2]="g" class="grid" vector-effect="non-scaling-stroke" /> }
        @for (l of limits(); track l.name) { <line x1="0" x2="100" [attr.y1]="l.y" [attr.y2]="l.y" [class]="'limit ' + l.name" vector-effect="non-scaling-stroke" /> }
        @if (area(); as a) { <path [attr.d]="a" fill="url(#fill)" class="area" /> }
        @if (line(); as d) { <path [attr.d]="d" class="line" fill="none" vector-effect="non-scaling-stroke" /> }
      </svg>
      @for (l of limits(); track l.name) { <span class="limit-label" [class]="l.name + (l.below ? ' below' : '')" [style.top.%]="l.y * 2.5">{{ l.name }} {{ l.text }}</span> }
      @if (cursor(); as c) {
        <span class="cursor" [style.left.%]="c.x"></span>
        <span class="dot" [style.left.%]="c.x" [style.top.%]="c.y * 2.5"></span>
        <span class="tip" [class.flip]="c.x > 62" [style.left.%]="c.x">
          <strong>{{ c.text }} {{ unit() }}</strong>
          <span>{{ c.time | date: 'mediumTime' }}</span>
        </span>
      }
    </div>
    <div class="axis"><span>{{ first() | date: 'shortTime' }}</span><span>{{ last() | date: 'shortTime' }}</span></div>
  `,
  styles: `
    :host { display: block; }
    .wrap { position: relative; border-radius: 8px; touch-action: pan-y; }
    svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; animation: reveal 1100ms var(--ease) both; }
    .grid { stroke: var(--line); stroke-width: 1; opacity: 0.7; }
    .line { stroke: var(--chart); stroke-width: 2.25; stroke-linejoin: round; stroke-linecap: round; }
        .limit { stroke-width: 1.25; stroke-dasharray: 4 4; }
    .limit.warning { stroke: var(--warn); } .limit.critical { stroke: var(--crit); }
    .limit-label { position: absolute; right: 0; transform: translateY(-110%); font-size: 0.75rem; font-weight: 600; padding: 0 0.25rem; background: var(--surface); border-radius: 4px; pointer-events: none; }
    .limit-label.below { transform: translateY(10%); }
    .limit-label.warning { color: var(--warn); } .limit-label.critical { color: var(--crit); }
    .cursor { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--ink-2); opacity: 0.5; pointer-events: none; }
    .dot { position: absolute; width: 0.75rem; height: 0.75rem; margin: -0.375rem 0 0 -0.375rem; border-radius: 50%; background: var(--chart); border: 2px solid var(--surface); pointer-events: none; }
    .tip { position: absolute; top: 0; transform: translateX(0.75rem); display: grid; padding: 0.375rem 0.625rem; background: var(--ink); color: var(--bg); border-radius: 8px; font-size: 0.8125rem; pointer-events: none; white-space: nowrap; z-index: 2; }
    .tip.flip { transform: translateX(calc(-100% - 0.75rem)); }
    .axis { display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--ink-2); margin-top: 0.25rem; }
    .wrap:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
    @keyframes reveal { from { clip-path: inset(-10% 100% -10% 0); } to { clip-path: inset(-10% -5% -10% 0); } }
  `
})
export class LineChart {
  readonly points = input.required<ChartPoint[]>();
  readonly unit = input('');
  readonly digits = input(1);
  readonly height = input(9);
  readonly warning = input<number | null>(null);
  readonly critical = input<number | null>(null);
  readonly name = input('Value');
  protected readonly grid = [10, 20, 30];
  protected readonly hover = signal<number | null>(null);

  private readonly valid = computed(() => this.points().map((p, i) => ({ ...p, i })).filter((p): p is ChartPoint & { i: number; value: number } => p.value !== null));
  private readonly range = computed(() => {
    const vals = this.valid().map(p => p.value);
    if (!vals.length) return { min: 0, max: 1 };
    let min = Math.min(...vals), max = Math.max(...vals);
    for (const l of [this.warning(), this.critical()]) if (l !== null && l >= min - (max - min) && l <= max + (max - min)) { min = Math.min(min, l); max = Math.max(max, l); }
    const pad = (max - min || 1) * 0.12;
    return { min: min - pad, max: max + pad };
  });
  private y(v: number): number { const { min, max } = this.range(); return 36 - ((v - min) / (max - min)) * 32; }
  private x(i: number): number { return (i / Math.max(1, this.points().length - 1)) * 100; }

  protected readonly line = computed(() => this.valid().map((p, n) => `${n ? 'L' : 'M'}${this.x(p.i).toFixed(2)} ${this.y(p.value).toFixed(2)}`).join(''));
  protected readonly area = computed(() => {
    const v = this.valid();
    return v.length < 2 ? '' : `${this.line()}L${this.x(v[v.length - 1].i).toFixed(2)} 40L${this.x(v[0].i).toFixed(2)} 40Z`;
  });
  protected readonly limits = computed(() =>
    ([['warning', this.warning()], ['critical', this.critical()]] as const)
      .filter((l): l is readonly ['warning' | 'critical', number] => l[1] !== null && l[1] >= this.range().min && l[1] <= this.range().max)
      .map(([name, v]) => ({ name, y: this.y(v), text: v.toLocaleString() + (this.unit() === '%' ? '%' : '') }))
      // Two limits close together: the lower one gets its name under the line.
      .map((l, _, all) => ({ ...l, below: all.some(o => o.y < l.y && l.y - o.y < 6) })));
  protected readonly first = computed(() => this.points()[0]?.time);
  protected readonly last = computed(() => this.points().at(-1)?.time);
  protected readonly cursor = computed(() => {
    const i = this.hover(), p = i === null ? undefined : this.points()[i];
    if (!p || p.value === null) return null;
    return { x: this.x(i!), y: this.y(p.value), time: p.time, text: p.value.toLocaleString(undefined, { minimumFractionDigits: this.digits(), maximumFractionDigits: this.digits() }) };
  });
  protected readonly summary = computed(() => {
    const v = this.valid().map(p => p.value);
    if (!v.length) return `${this.name()}: no data yet`;
    const f = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: this.digits() });
    return `${this.name()}, now ${f(v[v.length - 1])} ${this.unit()}, lowest ${f(Math.min(...v))}, highest ${f(Math.max(...v))}. Use the arrow keys to read each point.`;
  });

  protected move(e: PointerEvent): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.points().length;
    if (n) this.hover.set(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  }
  protected key(e: KeyboardEvent): void {
    const n = this.points().length, cur = this.hover() ?? n - 1;
    if (e.key === 'ArrowLeft') this.hover.set(Math.max(0, cur - 1));
    else if (e.key === 'ArrowRight') this.hover.set(Math.min(n - 1, cur + 1));
    else if (e.key === 'Escape') this.hover.set(null);
    else return;
    e.preventDefault();
  }
}
