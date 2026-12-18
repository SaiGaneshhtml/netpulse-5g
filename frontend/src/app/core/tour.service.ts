import { Injectable, signal } from '@angular/core';

const KEY = 'netpulse.tour.seen';

/** Opens the welcome tour once for a new visitor, and again whenever they ask for it. */
@Injectable({ providedIn: 'root' })
export class TourService {
  readonly open = signal(false);

  get seen(): boolean {
    try { return localStorage.getItem(KEY) === '1'; } catch { return true; }
  }

  start(): void { this.open.set(true); }

  close(): void {
    this.open.set(false);
    try { localStorage.setItem(KEY, '1'); } catch { /* The tour just shows again next time. */ }
  }

  /** Shows the tour the first time someone arrives. */
  startIfNew(): void { if (!this.seen) this.start(); }
}
