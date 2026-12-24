import { Component, computed, inject, input } from '@angular/core';
import { moonPath } from '../core/daylight';
import { DisplayService } from '../core/display.service';
import { Status } from '../core/models';

/**
 * The sky behind the headline. The light follows the visitor's date and time: the sun crosses by day, the moon by night,
 * in its real phase. The weather follows the network: clear when healthy, cloudy for a warning, a storm when a site is down.
 */
@Component({
  selector: 'app-sky',
  host: {
    'aria-hidden': 'true', '[class]': 'mood()',
    '[style.--sky-1]': 'light().top', '[style.--sky-2]': 'light().bottom', '[style.--x]': 'light().progress', '[style.--low]': 'low()'
  },
  template: `
    @if (light().dark) { <i class="stars"></i><i class="stars two"></i><i class="comet"></i> }
    @if (light().body === 'sun') {
      <i class="body sun"></i>
    } @else {
      <i class="body moon"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" /><path [attr.d]="moon()" /></svg></i>
    }
    <i class="gloom"></i>
    @for (c of clouds(); track c) {
      <svg viewBox="0 0 160 70" [class]="'cloud c' + c"><path d="M30 66a22 22 0 01-2-44 32 32 0 0160-8 26 26 0 0135 18 18 18 0 014 34z" /></svg>
    }
    @if (mood() === 'critical') { <i class="rain"></i> }
    <svg class="hills" viewBox="0 0 1000 160" preserveAspectRatio="none">
      <path class="far" d="M0 92C120 40 230 48 360 84s210 14 320-14 220-22 320 24v66H0z" />
      <path class="near" d="M0 118c150-34 280-26 430-6s330 12 570-20v68H0z" />
    </svg>
  `,
  styleUrl: './sky.css'
})
export class Sky {
  readonly mood = input<Status>('healthy');
  protected readonly light = inject(DisplayService).sky;
  protected readonly moon = computed(() => moonPath(this.light().moon));
  /** 0 at the top of the arc, 1 near the horizon. It drops quickly so the headline and numbers stay clear. */
  protected readonly low = computed(() => Math.min(1, Math.abs(this.light().progress * 2 - 1) / 0.35));
  protected readonly clouds = computed(() => (this.mood() === 'healthy' ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7]));
}
