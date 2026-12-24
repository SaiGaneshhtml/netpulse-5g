import { Component, computed, input } from '@angular/core';
import { Status } from '../../core/models';
import { StatusLabel } from '../status-label';

/** A half-circle dial from 0 to 100% with a mark where the warning starts. */
@Component({
  selector: 'app-gauge',
  imports: [StatusLabel],
  template: `
    <div class="dial" role="img" [attr.aria-label]="name() + ' ' + rounded() + '%, warning above ' + warning() + '%'">
      <svg viewBox="0 0 120 68" aria-hidden="true">
        <path d="M12 60a48 48 0 0196 0" class="track" />
        <path d="M12 60a48 48 0 0196 0" class="fill" pathLength="100" [style.stroke]="color()" [style.stroke-dashoffset]="100 - rounded()" />
        <line x1="8" x2="24" y1="60" y2="60" class="mark" [style.transform]="'rotate(' + warning() * 1.8 + 'deg)'" />
      </svg>
      <strong>{{ rounded() }}%</strong>
    </div>
    <p>{{ name() }}</p>
    <app-status [status]="status()" />
  `,
  styles: `
    :host { display: grid; justify-items: center; gap: 0.125rem; text-align: center; }
    .dial { position: relative; width: 100%; max-width: 12rem; }
    svg { display: block; width: 100%; overflow: visible; }
    path { fill: none; stroke-width: 14; stroke-linecap: round; }
    .track { stroke: var(--surface-2); }
    .fill { stroke-dasharray: 100 110; transition: stroke-dashoffset 900ms var(--ease); animation: dial 1300ms var(--ease) backwards; animation-play-state: var(--play, running); }
    @keyframes dial { from { stroke-dashoffset: 100; } }
    .mark { stroke: var(--ink); stroke-width: 2; stroke-linecap: round; transform-origin: 60px 60px; }
    strong { position: absolute; inset: auto 0 0; font-size: 1.875rem; line-height: 1; font-weight: 800; }
    p { margin-top: 0.5rem; font-weight: 600; }
  `
})
export class Gauge {
  readonly name = input.required<string>();
  readonly value = input.required<number>();
  readonly color = input('var(--s1)');
  readonly warning = input(75);
  readonly status = input<Status>('healthy');
  protected readonly rounded = computed(() => Math.round(Math.max(0, Math.min(100, this.value()))));
}
