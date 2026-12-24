import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { Series, format, niceTicks, tickText } from './scale';

let next = 0;

/**
 * One, two, three or more lines on one shared scale. `stacked` turns them into layers that add up.
 * Click a name to hide or show it; colours never change when something is hidden.
 */
@Component({
  selector: 'app-trend',
  imports: [DatePipe],
  template: `
    <ul class="legend">
      @for (s of series(); track s.name) {
        <li><button type="button" [attr.aria-pressed]="!hidden().has(s.name)" (click)="toggle(s.name)" [title]="hidden().has(s.name) ? 'Show ' + s.name : 'Hide ' + s.name">
          <i [style.background]="s.color"></i><span>{{ s.name }}</span><b>{{ now(s) }}</b>
        </button></li>
      }
    </ul>
    <div class="frame" [style.height.rem]="height()">
      <div class="ticks" aria-hidden="true">@for (t of ticks(); track t.value) { <span [style.top.%]="t.y">{{ t.text }}</span> }</div>
      <div class="plot" tabindex="0" role="img" [attr.aria-label]="summary()" (pointermove)="move($event)" (pointerleave)="hover.set(null)" (keydown)="key($event)" (blur)="hover.set(null)">
        <svg [class.clip]="beyond()" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            @for (l of lines(); track l.name) {
              <linearGradient [attr.id]="uid + l.index" x1="0" y1="0" x2="0" y2="1"><stop offset="0" [style.stop-color]="l.color" [attr.stop-opacity]="stacked() ? 0.9 : 0.26" /><stop offset="1" [style.stop-color]="l.color" [attr.stop-opacity]="stacked() ? 0.62 : 0" /></linearGradient>
            }
          </defs>
          @for (t of ticks(); track t.value) { <line x1="0" x2="100" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" vector-effect="non-scaling-stroke" /> }
          <g class="draw">
            @for (l of lines(); track l.name) {
              @if (l.area) { <path [attr.d]="l.area" [attr.fill]="'url(#' + uid + l.index + ')'" /> }
              <path [attr.d]="l.line" class="line" [class.edge]="stacked()" [style.stroke]="stacked() ? 'var(--surface)' : l.color" vector-effect="non-scaling-stroke" />
            }
          </g>
        </svg>
        @if (!cursor() && !stacked()) {
          @for (l of lines(); track l.name) { @if (l.end; as e) { <span class="end" [style.left.%]="e.x" [style.top.%]="e.y" [style.--c]="l.color"></span> } }
        }
        @if (cursor(); as c) {
          <span class="cursor" [style.left.%]="c.x"></span>
          @for (d of c.dots; track d.name) { <span class="dot" [style.left.%]="c.x" [style.top.%]="d.y" [style.background]="d.color"></span> }
          <span class="tip" [class.flip]="c.x > 55" [style.left.%]="c.x">
            <span class="when">{{ c.time | date: 'shortTime' }}</span>
            @for (d of c.dots; track d.name) { <span class="row"><i [style.background]="d.color"></i>{{ d.name }}<b>{{ d.text }}{{ suffix() }}</b></span> }
            @if (stacked()) { <span class="row total">Total<b>{{ c.total }}{{ suffix() }}</b></span> }
          </span>
        }
      </div>
    </div>
    <div class="times" aria-hidden="true">@for (t of marks(); track $index) { <span>{{ t | date: 'shortTime' }}</span> }</div>
    @if (beyond(); as b) { <p class="beyond">Zoomed in on the normal range. Short faults run off the edge, {{ b }}.</p> }
  `,
  styleUrl: './trend.css'
})
export class Trend {
  readonly series = input.required<Series[]>();
  readonly times = input.required<string[]>();
  readonly unit = input('');
  readonly digits = input(0);
  readonly height = input(13);
  readonly stacked = input(false);
  /** Start the scale at zero. Use it for amounts; rates close to 100% read better zoomed in. */
  readonly zero = input(false);
  /** Fit the scale to the usual values, so one outage does not flatten everything else. The chart then says how far the outage went. */
  readonly focus = input(false);
  readonly name = input('Trend');

  protected readonly uid = `trend-${next++}-`;
  protected readonly hover = signal<number | null>(null);
  protected readonly hidden = signal<ReadonlySet<string>>(new Set());
  protected readonly suffix = computed(() => (this.unit() === '%' ? '%' : this.unit() ? ` ${this.unit()}` : ''));
  private readonly shown = computed(() => this.series().map((s, index) => ({ ...s, index })).filter(s => !this.hidden().has(s.name)));

  /** Where each point is drawn: the value itself, or the running total when stacked. */
  private readonly drawn = computed(() => {
    const base = this.times().map(() => 0);
    return this.shown().map(s => {
      const low = [...base];
      const top = s.values.map((v, i) => (this.stacked() ? (base[i] = (base[i] ?? 0) + (v ?? 0)) : v));
      return { ...s, low, top };
    });
  });
  private readonly range = computed(() => {
    const all = this.drawn().flatMap(s => s.top).filter((v): v is number => v !== null);
    if (!all.length) return { ticks: [0, 1], min: 0, max: 1, beyond: '' };
    const low = Math.min(...all), high = Math.max(...all);
    let min = low, max = high;
    if (this.focus()) {
      const sorted = [...all].sort((a, b) => a - b);
      const at = (f: number) => sorted[Math.round(f * (sorted.length - 1))];
      const middle = at(0.5), usual = (at(0.8) - at(0.2) || Math.abs(middle) * 0.01 || 1) * 2.5;
      min = Math.max(low, middle - usual);
      max = Math.min(high, middle + usual);
    }
    if (this.zero() || this.stacked()) min = 0;
    else { const pad = (max - min || Math.abs(max) || 1) * 0.08; min = Math.max(0, min - pad); max += pad; }
    if (this.unit() === '%') max = Math.min(100, max);
    const ticks = niceTicks(min, max);
    const past = [low < ticks[0] ? `down to ${format(low, this.digits())}${this.suffix()}` : '', high > ticks[ticks.length - 1] ? `up to ${format(high, this.digits())}${this.suffix()}` : ''];
    return { ticks, min: ticks[0], max: ticks[ticks.length - 1], beyond: past.filter(Boolean).join(' and ') };
  });
  private y(v: number): number { const { min, max } = this.range(); return 100 - ((v - min) / (max - min || 1)) * 100; }
  private x(i: number): number { return (i / Math.max(1, this.times().length - 1)) * 100; }

  protected readonly beyond = computed(() => this.range().beyond);
  protected readonly ticks = computed(() => this.range().ticks.map(value => ({ value, y: this.y(value), text: tickText(value) + (this.unit() === '%' ? '%' : '') })));
  protected readonly lines = computed(() => {
    const at = (i: number, v: number) => `${this.x(i).toFixed(2)} ${this.y(v).toFixed(2)}`;
    return this.drawn().map(s => {
      const points = s.top.flatMap((v, i) => (v === null ? [] : [{ i, v }]));
      const line = points.map((p, n) => (n ? 'L' : 'M') + at(p.i, p.v)).join('');
      const last = points.at(-1);
      // Several see-through fills on top of each other turn muddy, so only a single or double line gets one.
      const fill = points.length > 1 && (this.stacked() || this.series().length <= 2);
      const floor = this.stacked()
        ? [...points].reverse().map(p => 'L' + at(p.i, s.low[p.i] ?? 0)).join('')
        : last ? `L${this.x(last.i).toFixed(2)} 100L${this.x(points[0].i).toFixed(2)} 100` : '';
      return { name: s.name, color: s.color, index: s.index, line, area: fill ? `${line}${floor}Z` : '', end: last ? { x: this.x(last.i), y: Math.max(0, Math.min(100, this.y(last.v))) } : null };
    });
  });
  protected readonly marks = computed(() => {
    const t = this.times();
    return t.length < 2 ? t : [0, 0.25, 0.5, 0.75, 1].map(f => t[Math.round(f * (t.length - 1))]);
  });
  protected readonly cursor = computed(() => {
    const i = this.hover();
    const time = i === null ? undefined : this.times()[i];
    if (i === null || !time) return null;
    const dots = this.drawn().flatMap(s => {
      const value = s.values[i] ?? null, top = s.top[i] ?? null;
      return value === null || top === null ? [] : [{ name: s.name, color: s.color, value, y: Math.max(0, Math.min(100, this.y(top))), text: format(value, this.digits()) }];
    });
    return dots.length ? { x: this.x(i), time, dots, total: format(dots.reduce((a, d) => a + d.value, 0), this.digits()) } : null;
  });
  protected readonly summary = computed(() => `${this.name()}. ${this.shown().map(s => `${s.name} now ${this.now(s)}`).join(', ')}. Use the arrow keys to read each point.`);

  protected now(s: Series): string {
    const v = s.values.filter((n): n is number => n !== null).at(-1);
    return v === undefined ? 'No data' : format(v, this.digits()) + this.suffix();
  }
  protected toggle(name: string): void {
    this.hidden.update(old => {
      const set = new Set(old);
      if (!set.delete(name)) set.add(name);
      return set.size === this.series().length ? old : set; // Never hide the last one.
    });
  }
  protected move(e: PointerEvent): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.times().length;
    if (n && r.width) this.hover.set(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  }
  protected key(e: KeyboardEvent): void {
    const n = this.times().length, at = this.hover() ?? n;
    if (e.key === 'ArrowLeft') this.hover.set(Math.max(0, at - 1));
    else if (e.key === 'ArrowRight') this.hover.set(Math.min(n - 1, at + 1));
    else if (e.key === 'Escape') this.hover.set(null);
    else return;
    e.preventDefault();
  }
}
