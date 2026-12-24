import { Component, computed, input } from '@angular/core';
import { Slice, format } from './scale';

/** Bars that lie down, longest first, with the value at the end. Best for comparing a handful of named things. */
@Component({
  selector: 'app-ranks',
  template: `
    <ul>
      @for (r of rows(); track r.name; let i = $index) {
        <li [style.--i]="i"><span class="name">{{ r.name }}</span>
          <span class="track"><span class="bar" [style.width.%]="r.size" [style.background]="r.color"></span></span>
          <b>{{ r.text }}{{ unit() === '%' ? '%' : '' }}@if (unit() !== '%') { <small>{{ unit() }}</small> }</b></li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    ul { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; row-gap: 0.875rem; column-gap: 0.875rem; }
    li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; font-size: 0.9375rem; }
    .track { height: 1.25rem; border-radius: 6px; background: var(--surface-2); }
    .bar { display: block; height: 100%; min-width: 3px; border-radius: 3px 6px 6px 3px; transform-origin: left; animation: slide 900ms calc(var(--i) * 80ms) var(--ease) both; animation-play-state: var(--play, running); transition: width 700ms var(--ease); }
    @keyframes slide { from { transform: scaleX(0); } }
    b { text-align: right; white-space: nowrap; }
    small { font-size: 0.8125rem; font-weight: 500; color: var(--ink-2); }
  `
})
export class Ranks {
  readonly items = input.required<Slice[]>();
  readonly unit = input('');
  readonly digits = input(0);
  protected readonly rows = computed(() => {
    const max = Math.max(...this.items().map(i => i.value), 0) || 1;
    return [...this.items()].sort((a, b) => b.value - a.value).map(i => ({ ...i, size: (i.value / max) * 100, text: format(i.value, this.digits()) }));
  });
}
