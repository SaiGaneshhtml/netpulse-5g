import { Component, computed, input, signal } from '@angular/core';
import { Slice, format } from './scale';

/** Shares of one whole: a ring with the total in the middle, or a full pie. Each part's number is written beside it. */
@Component({
  selector: 'app-donut',
  template: `
    <div class="wrap">
      <div class="ring" role="img" [attr.aria-label]="summary()">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" [attr.r]="radius()" class="track" [attr.stroke-width]="width()" />
          @for (p of parts(); track p.name) {
            @if (p.share) {
              <circle cx="50" cy="50" [attr.r]="radius()" pathLength="100" class="part" [class.dim]="picked() && picked() !== p.name"
                [attr.stroke-width]="width()" [style.stroke]="p.color" [style.stroke-dasharray]="p.dash + ' ' + (100 - p.dash)" [style.stroke-dashoffset]="-p.start"
                (pointerenter)="picked.set(p.name)" (pointerleave)="picked.set('')" />
            }
          }
          <circle cx="50" cy="50" r="25" class="cover" [class.pie]="pie()" pathLength="100" />
        </svg>
        @if (!pie()) { <p class="middle" aria-hidden="true"><strong>{{ middle().value }}</strong><span>{{ middle().label }}</span></p> }
      </div>
      <ul>
        @for (p of parts(); track p.name) {
          <li [class.on]="picked() === p.name" (pointerenter)="picked.set(p.name)" (pointerleave)="picked.set('')">
            <i [style.background]="p.color"></i><span>{{ p.name }}</span><b>{{ p.text }}</b><em>{{ p.percent }}%</em>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    :host { display: block; container-type: inline-size; }
    .wrap { display: grid; grid-template-columns: minmax(8rem, 12.5rem) minmax(0, 1fr); gap: 1.5rem; align-items: center; }
    .ring { position: relative; }
    svg { display: block; width: 100%; transform: rotate(-90deg); overflow: visible; }
    circle { fill: none; }
    .track { stroke: var(--surface-2); }
    .part { cursor: default; transition: opacity 200ms, stroke-dasharray 700ms var(--ease), stroke-dashoffset 700ms var(--ease); }
    .part.dim { opacity: 0.35; }
    /* A lid that swings away, so the parts sweep into view. */
    .cover { stroke: var(--surface); stroke-width: 52; stroke-dasharray: 100 100; stroke-dashoffset: -100; opacity: 0; pointer-events: none; animation: sweep 1300ms var(--ease) both; animation-play-state: var(--play, running); }
    @keyframes sweep { from { stroke-dashoffset: 0; opacity: 1; } 99% { stroke-dashoffset: -100; opacity: 1; } to { stroke-dashoffset: -100; opacity: 0; } }
    .middle { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; pointer-events: none; }
    .middle strong { font-size: 1.875rem; line-height: 1.05; font-weight: 800; }
    .middle span { font-size: 0.8125rem; color: var(--ink-2); }
    ul { display: grid; gap: 0.125rem; }
    li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto 2.75rem; align-items: center; gap: 0.5rem; padding: 0.3125rem 0.5rem; border-radius: 10px; font-size: 0.9375rem; transition: background-color 160ms; }
    li.on { background: var(--surface-2); }
    i { width: 0.75rem; height: 0.75rem; border-radius: 4px; }
    em { font-style: normal; text-align: right; color: var(--ink-2); font-size: 0.875rem; }
    @container (max-width: 27rem) { .wrap { grid-template-columns: 8rem minmax(0, 1fr); gap: 1rem; } li { grid-template-columns: auto minmax(0, 1fr) auto; font-size: 0.875rem; } em { display: none; } .middle strong { font-size: 1.375rem; } .middle span { max-width: 4.25rem; font-size: 0.6875rem; line-height: 1.15; } }
    @container (max-width: 17rem) { .wrap { grid-template-columns: 1fr; gap: 1rem; } .ring { width: 11rem; margin-inline: auto; } }
  `
})
export class Donut {
  readonly slices = input.required<Slice[]>();
  readonly label = input('Total');
  readonly pie = input(false);
  readonly name = input('Share');
  protected readonly picked = signal('');
  protected readonly radius = computed(() => (this.pie() ? 24.5 : 41));
  protected readonly width = computed(() => (this.pie() ? 49 : 16));
  private readonly total = computed(() => this.slices().reduce((a, s) => a + s.value, 0));

  protected readonly parts = computed(() => {
    const total = this.total();
    const many = this.slices().filter(s => s.value > 0).length > 1;
    let start = 0;
    return this.slices().map(s => {
      const share = total ? (s.value / total) * 100 : 0;
      const part = { ...s, share, start, dash: many ? Math.max(0.4, share - (this.pie() ? 0.9 : 0.8)) : share, percent: Math.round(share), text: format(s.value) };
      start += share;
      return part;
    });
  });
  protected readonly middle = computed(() => {
    const p = this.parts().find(s => s.name === this.picked());
    return p ? { value: `${p.percent}%`, label: p.name } : { value: format(this.total()), label: this.label() };
  });
  protected readonly summary = computed(() => `${this.name()}: ${this.parts().map(p => `${p.name} ${p.text}, ${p.percent}%`).join('; ')}`);
}
