import { Component, input } from '@angular/core';
import { Status } from '../core/models';

/** A radio tower. It sends calm rings when healthy, and gets a cloud or a storm when something is wrong. */
@Component({
  selector: 'app-tower',
  template: `
    <svg viewBox="0 0 120 150" aria-hidden="true" [class]="status()">
      @if (status() !== 'critical') { <g class="waves"><circle cx="60" cy="52" r="14" /><circle cx="60" cy="52" r="14" /><circle cx="60" cy="52" r="14" /></g> }
      <path class="legs" d="M60 58L42 148M60 58l18 90M54 88h12M50 108h20M46 128h28M54 88l16 20M66 88l-16 20M50 108l24 20M70 108l-24 20" />
      <rect class="pole" x="57" y="38" width="6" height="26" rx="3" />
      <rect class="panel" x="42" y="40" width="9" height="24" rx="4" /><rect class="panel" x="69" y="40" width="9" height="24" rx="4" /><rect class="panel mid" x="55.5" y="43" width="9" height="24" rx="4" />
      <circle class="lamp" cx="60" cy="35" r="5" />
      @if (status() !== 'healthy') {
        <g class="cloud"><path d="M36 30a11 11 0 011-22 16 16 0 0130-3 12 12 0 0116 9 8.500 8.500 0 01-1 16z" />
          @if (status() === 'critical') { <path class="bolt" d="M64 24l-11 16h8l-4 14 14-19h-8l5-11z" /> }
        </g>
      }
    </svg>
  `,
  styles: `
    :host { display: block; }
    svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .legs { fill: none; stroke: var(--tower); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
    .pole { fill: var(--tower); }
    .panel { fill: #fff; stroke: var(--tower); stroke-width: 2; } .mid { fill: #ff7a45; }
    .lamp { fill: var(--ok-fill); } .warning .lamp { fill: var(--warn-fill); } .critical .lamp { fill: var(--crit-fill); }
    .critical .lamp { animation: blink 1s steps(2, jump-none) infinite; }
    .waves circle { fill: none; stroke: #fff; stroke-width: 3; transform-origin: 60px 52px; animation: wave 3s linear infinite; opacity: 0; }
    .waves circle:nth-child(2) { animation-delay: -1s; } .waves circle:nth-child(3) { animation-delay: -2s; }
    .cloud > path:first-child { fill: var(--storm); }
    .warning .cloud > path:first-child { fill: var(--haze); }
    .cloud { animation: hover 4s ease-in-out infinite; }
    .bolt { fill: #ffd23f; animation: strike 2.2s infinite; }
    @keyframes wave { 0% { transform: scale(0.8); opacity: 0; } 15% { opacity: 0.95; } 100% { transform: scale(3.6); opacity: 0; } }
    @keyframes blink { from { opacity: 1; } to { opacity: 0.25; } }
    @keyframes hover { 50% { transform: translateX(4px); } }
    @keyframes strike { 0%, 8%, 16%, 60% { opacity: 1; } 12%, 78%, 96% { opacity: 0.15; } }
  `
})
export class Tower {
  readonly status = input<Status>('healthy');
}
