import { Component, input } from '@angular/core';

export type Mood = 'watching' | 'looking' | 'waiting' | 'fixing' | 'happy' | 'help';

/** Only a picture. The words next to it say the same, so screen readers skip it. */
@Component({
  selector: 'app-robot',
  template: `
    <svg [class]="mood()" viewBox="20 0 112 124" aria-hidden="true">
      <g class="all">
        <path class="limb" d="M66 26V14" /><circle class="glow lamp" cx="66" cy="11" r="6" />
        <rect class="shell" x="28" y="26" width="76" height="54" rx="18" /><rect class="screen" x="37" y="36" width="58" height="34" rx="11" />
        <g class="eyes">
          @switch (mood()) {
            @case ('happy') { <path class="line" d="M46 56q6-9 12 0M74 56q6-9 12 0" /> }
            @case ('help') { <circle class="glow" cx="52" cy="54" r="6" /><circle class="glow" cx="80" cy="54" r="6" /><path class="line" d="M45 45l11-4M87 45l-11-4" /> }
            @default { <circle class="glow" cx="52" cy="53" r="6.5" /><circle class="glow" cx="80" cy="53" r="6.5" /> }
          }
        </g>
        <rect class="shell" x="42" y="85" width="48" height="36" rx="12" /><circle class="glow" cx="66" cy="103" r="5" />
        <path class="limb" d="M42 95q-13 4-13 17" />
        <g class="hand">
          <path class="limb" d="M90 95q13 0 18-10" />
          @if (mood() === 'looking') { <circle class="tool" cx="117" cy="67" r="11" /><path class="tool" d="M112 77l-4 8" /> }
          @if (mood() === 'fixing') { <path class="tool" d="M108 86l7-20M108 57q-2 9 7 10 9 2 11-7" /> }
        </g>
      </g>
      @if (mood() === 'waiting') { <text class="glow sign" x="108" y="42">?</text> }
      @if (mood() === 'help') { <text class="glow sign" x="110" y="42">!</text> }
    </svg>
  `,
  styles: `
    :host { display: block; }
    svg { --glow: #6cc5d9; display: block; width: 100%; height: 100%; overflow: visible; }
    .watching, .happy { --glow: #4fd58a; } .waiting { --glow: #ffb020; } .help { --glow: #ff7d85; }
    .shell { fill: var(--surface); stroke: var(--robot-line, var(--ink)); stroke-width: 4; } .screen { fill: #0f1b3d; }
    .glow { fill: var(--glow); transition: fill 300ms; } .line { fill: none; stroke: var(--glow); stroke-width: 4; stroke-linecap: round; }
    .limb, .tool { fill: none; stroke: var(--robot-line, var(--ink)); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; } .tool { stroke: var(--accent); }
    .sign { font: 800 30px var(--font); }
    .all, .eyes, .hand { transform-box: view-box; } .hand { transform-origin: 90px 95px; } .eyes { transform-origin: 66px 53px; }
    .watching .eyes { animation: look 7s infinite; } .looking .eyes { animation: read 1.8s infinite; } .looking .hand { animation: sweep 1.8s ease-in-out infinite; }
    .fixing .hand { animation: work 0.5s ease-in-out infinite alternate; } .happy .all { animation: hop 0.6s ease-in-out 3; } .waiting .hand, .help .hand { animation: wave 2.4s ease-in-out infinite; }
    @keyframes look { 0%, 20%, 100% { transform: none; } 30%, 45% { transform: translateX(-6px); } 55%, 75% { transform: translateX(6px); } 85% { transform: scaleY(0.1); } 88% { transform: none; } }
    @keyframes read { 0%, 100% { transform: translate(-4px, 2px); } 50% { transform: translate(6px, 2px); } }
    @keyframes sweep { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(8deg); } }
    @keyframes work { from { transform: rotate(-12deg); } to { transform: rotate(14deg); } }
    @keyframes wave { 0%, 40%, 100% { transform: none; } 10%, 30% { transform: rotate(-22deg); } 20% { transform: rotate(4deg); } }
    @keyframes hop { 50% { transform: translateY(-9px); } }
    @media (prefers-reduced-motion: reduce) { .all, .eyes, .hand { animation: none !important; } }
  `
})
export class Robot {
  readonly mood = input<Mood>('watching');
}
