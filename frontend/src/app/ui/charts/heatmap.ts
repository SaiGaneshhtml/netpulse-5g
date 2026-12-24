import { Component, computed, input, signal } from '@angular/core';
import { format } from './scale';

export interface HeatRow { name: string; values: (number | null)[] }

/** A grid of places against time. One colour, darker means more. */
@Component({
  selector: 'app-heatmap',
  template: `
    <div class="grid" role="img" [attr.aria-label]="summary()">
      @for (r of cells(); track r.name; let y = $index) {
        <span class="name">{{ r.name }}</span>
        <div class="row">
          @for (c of r.cells; track $index) {
            <span class="cell" [class.on]="at() === c" [style.background]="c.fill" [style.--i]="$index + y" (pointerenter)="at.set(c)" (pointerleave)="at.set(null)"></span>
          }
        </div>
      }
      <span></span><div class="times" aria-hidden="true"><span>{{ from() }}</span><span>{{ to() }}</span></div>
    </div>
    <div class="foot">
      <p class="read">{{ at() ? at()!.text : hint() }}</p>
      <p class="scale" aria-hidden="true"><span>{{ low() }}</span><i></i><span>{{ high() }} {{ unit() }}</span></p>
    </div>
  `,
  styles: `
    :host { display: block; }
    .grid { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 0.75rem; align-items: center; }
    .name { font-size: 0.875rem; color: var(--ink-2); }
    .row { display: flex; gap: 4px; }
    .cell { flex: 1; min-width: 0; height: 2.125rem; border-radius: 7px; animation: pop 500ms calc(var(--i) * 40ms) var(--ease) both; animation-play-state: var(--play, running); transition: background-color 500ms; }
    .cell.on { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--ink); }
    @keyframes pop { from { opacity: 0; transform: scale(0.4); } }
    .times, .foot { display: flex; justify-content: space-between; gap: 0.5rem 1rem; font-size: 0.75rem; color: var(--ink-2); }
    .foot { flex-wrap: wrap; align-items: center; margin-top: 0.75rem; font-size: 0.875rem; }
    .scale { display: flex; align-items: center; gap: 0.5rem; }
    .scale i { width: 6rem; height: 0.625rem; border-radius: 999px; background: linear-gradient(90deg, var(--heat-0), var(--heat-1)); }
    @media (max-width: 30rem) { .row, .grid { column-gap: 3px; } .grid { column-gap: 0.5rem; } .cell { border-radius: 5px; } }
  `
})
export class Heatmap {
  readonly rows = input.required<HeatRow[]>();
  /** One label per column, for example a clock time. */
  readonly columns = input.required<string[]>();
  readonly unit = input('');
  readonly digits = input(1);
  readonly hint = input('Darker means more. Point at a square to read it.');
  protected readonly at = signal<{ text: string; fill: string } | null>(null);

  private readonly range = computed(() => {
    const all = this.rows().flatMap(r => r.values).filter((v): v is number => v !== null);
    return all.length ? { min: Math.min(...all), max: Math.max(...all) } : { min: 0, max: 1 };
  });
  protected readonly low = computed(() => format(this.range().min, 0));
  protected readonly high = computed(() => format(this.range().max, 0));
  protected readonly from = computed(() => this.columns()[0] ?? '');
  protected readonly to = computed(() => this.columns().at(-1) ?? '');
  protected readonly cells = computed(() => {
    const { min, max } = this.range();
    return this.rows().map(r => ({
      name: r.name,
      cells: r.values.map((v, i) => ({
        fill: v === null ? 'var(--surface-2)' : `color-mix(in oklab, var(--heat-1) ${Math.round(((v - min) / (max - min || 1)) * 100)}%, var(--heat-0))`,
        text: `${r.name}, ${this.columns()[i] ?? ''}: ${v === null ? 'no data' : `${format(v, this.digits())} ${this.unit()}`}`
      }))
    }));
  });
  protected readonly summary = computed(() => this.cells().map(r => r.cells.at(-1)?.text).join('; '));
}
