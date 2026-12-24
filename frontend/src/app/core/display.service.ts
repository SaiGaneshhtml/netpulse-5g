import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { daylight } from './daylight';

/** Follows the visitor's clock: day colours while the sun is up, night colours after sunset. Nobody has to press anything. */
@Injectable({ providedIn: 'root' })
export class DisplayService {
  readonly now = signal(new Date());
  readonly sky = computed(() => daylight(this.now()));
  readonly dark = computed(() => this.sky().dark);

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect(() => { document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light'; });
  }
}
