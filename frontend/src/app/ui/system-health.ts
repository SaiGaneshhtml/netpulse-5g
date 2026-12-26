import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap, timer } from 'rxjs';
import { DataService, SystemHealth } from '../core/data.service';
import { StatusLabel } from './status-label';

const EVERY_MS = 10_000;

/** Admin-only. Shows how NetPulse's own containers are, as seen by Agent 5G. Hidden when Agent 5G is not set up. */
@Component({
  selector: 'app-system-health',
  imports: [DatePipe, StatusLabel],
  styles: `
    .panel { display: grid; gap: 1rem; padding: 1.25rem; margin-bottom: 1.25rem; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem 1.5rem; }
    .parts { display: grid; gap: 0 1.5rem; }
    .parts li { display: grid; gap: 0.125rem; padding: 0.75rem 0; border-top: 1px solid var(--line); align-content: start; }
    .top { display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; }
    .detail { overflow-wrap: anywhere; }
    @media (min-width: 48rem) { .parts { grid-template-columns: repeat(3, 1fr); } }
  `,
  template: `
    @if (health(); as h) {
      @if (h.enabled) {
        <section class="card panel" aria-labelledby="system-title">
          <div class="head">
            <div>
              <h2 id="system-title">System health</h2>
              <p class="muted small">The real parts NetPulse runs on, not demo data. Watched by Agent 5G{{ h.checkedAt ? ', checked ' + (h.checkedAt | date: 'mediumTime') : '' }}.</p>
            </div>
            @if (h.link) { <a class="btn btn-secondary" [href]="h.link" target="_blank" rel="noopener">Open Agent 5G</a> }
          </div>
          <div role="status">
            @if (h.problem) {
              <p class="notice">{{ h.problem }}</p>
            } @else {
              <ul class="parts">
                @for (p of h.parts; track p.name) {
                  <li><span class="top"><strong>{{ p.name }}</strong><app-status [status]="p.state" /></span><span class="muted small detail">{{ p.detail }}</span></li>
                }
              </ul>
            }
          </div>
        </section>
      }
    }
  `
})
export class SystemHealthPanel implements OnInit {
  private readonly data = inject(DataService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly health = signal<SystemHealth | null>(null);

  ngOnInit(): void {
    const lost = (): SystemHealth | null => {
      const h = this.health();
      return h && { ...h, problem: "NetPulse's backend is not answering. Agent 5G can say why.", parts: [], checkedAt: null };
    };
    const updates = timer(0, EVERY_MS)
      .pipe(switchMap(() => this.data.system().pipe(catchError(() => of(lost())))), takeUntilDestroyed(this.destroyRef))
      .subscribe(h => {
        this.health.set(h);
        if (h && !h.enabled) updates.unsubscribe(); // not set up here, so stop asking
      });
  }
}
