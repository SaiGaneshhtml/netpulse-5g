import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { TourService } from '../core/tour.service';

interface Step { title: string; body: string; icon: string; go?: { label: string; path: string; query?: Record<string, string> } }

const STEPS: Step[] = [
  { title: 'Welcome to NetPulse 5G', icon: 'M2 12h4l3-8 4 16 3-8h6', body: 'This app watches a 5G mobile network and tells you if it is healthy: are phones connecting, is data fast, is the equipment OK. Everything you see is demo data from a simulator, so you can explore safely.' },
  { title: 'Overview: the big picture', icon: 'M3 12l9-8 9 8M5 10v10h14V10', body: 'Look at the sky. Clear means the network is healthy, clouds mean a warning, and a storm over a tower shows where the problem is. The sun and moon follow your own clock. The charts below fill in the details.', go: { label: 'Open Overview', path: '/overview' } },
  { title: 'Agent 5G: ask and fix', icon: 'M12 6V3M6 6h12a3 3 0 013 3v5a3 3 0 01-3 3H6a3 3 0 01-3-3V9a3 3 0 013-3zM8.5 11.5v.1M15.5 11.5v.1M9 21h6', body: 'The robot in the corner is your guide to this network. Press "Break something for me" and ask what is wrong. It reads the live numbers, tells you the cause and offers a fix. Nothing happens without your yes.' },
  { title: 'KPIs: how well it works', icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2', body: 'A KPI is a number that shows network quality, like how many phones connect or how fast data is. Pick one to see a big chart. Switch the site or the time range (15 minutes, 1 hour, 6 hours) at the top.', go: { label: 'Open KPIs', path: '/kpis', query: { kpi: 'latency' } } },
  { title: 'Alarms: what went wrong', icon: 'M12 3l10 18H2zM12 10v5M12 18v.1', body: 'When something breaks, an alarm appears here within seconds. Alarms clear by themselves when the problem ends. The History tab keeps the old ones.', go: { label: 'Open Alarms', path: '/alarms' } },
  { title: 'Inventory: the equipment', icon: 'M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 11a2 2 0 100-4 2 2 0 000 4z', body: 'See every site on a map, with its servers and radios. Bars show how busy and how hot each server is. Click a pin to focus on one site.', go: { label: 'Open Inventory', path: '/inventory' } },
  { title: 'Make it yours', icon: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8', body: 'As a guest you can look at everything. Create a free account to download KPI and alarm data as CSV. Need this help again? Press the Guide button at the top any time.' }
];

@Component({
  selector: 'app-tour',
  imports: [RouterLink],
  styleUrl: './tour.css',
  template: `
    @if (tour.open()) {
      <div class="scrim" (click)="skip()" aria-hidden="true"></div>
      <div class="dialog card" role="dialog" aria-modal="true" aria-labelledby="tour-title" (keydown)="key($event)" #dlg>
        <button type="button" class="btn btn-quiet close" (click)="skip()" aria-label="Close the guide">Skip</button>
        <svg class="icon" viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="step().icon" /></svg>
        <p class="muted small" aria-live="polite">Step {{ index() + 1 }} of {{ steps.length }}</p>
        <h2 id="tour-title" tabindex="-1" #heading>{{ step().title }}</h2>
        <p class="body">{{ step().body }}</p>
        @if (step().go; as go) {
          <button type="button" class="btn btn-secondary" (click)="visit(go.path, go.query)">{{ go.label }}</button>
        }
        <ol class="dots" aria-hidden="true">@for (s of steps; track s.title; let i = $index) { <li [class.on]="i === index()" [class.done]="i < index()"></li> }</ol>
        <div class="nav">
          <button type="button" class="btn btn-quiet" (click)="back()" [disabled]="index() === 0">Back</button>
          @if (last()) {
            @if (auth.isGuest()) { <a routerLink="/signup" class="btn btn-secondary" (click)="tour.close()">Create account</a> }
            <button type="button" class="btn btn-primary" (click)="skip()">Start exploring</button>
          } @else {
            <button type="button" class="btn btn-primary" (click)="next()">Next</button>
          }
        </div>
      </div>
    }
  `
})
export class Tour {
  protected readonly tour = inject(TourService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly steps = STEPS;
  protected readonly index = signal(0);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private opener: HTMLElement | null = null;

  protected step(): Step { return STEPS[this.index()]; }
  protected last(): boolean { return this.index() === STEPS.length - 1; }

  constructor() {
    effect(() => {
      if (this.tour.open()) {
        this.opener = document.activeElement as HTMLElement | null;
        this.index.set(0);
      }
    });
    effect(() => { this.index(); this.heading()?.nativeElement.focus(); });
  }

  protected next(): void { this.index.update(i => Math.min(STEPS.length - 1, i + 1)); }
  protected back(): void { this.index.update(i => Math.max(0, i - 1)); }
  protected skip(): void { this.tour.close(); this.opener?.focus?.(); }
  protected visit(path: string, query?: Record<string, string>): void { this.tour.close(); void this.router.navigate([path], { queryParams: query }); }

  protected key(e: KeyboardEvent): void {
    if (e.key === 'Escape') return this.skip();
    if (e.key === 'ArrowRight' && !this.last()) this.next();
    if (e.key === 'ArrowLeft') this.back();
    if (e.key === 'Tab') {
      // Keep keyboard focus inside the dialog while it is open.
      const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
      const first = items[0], end = items.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement?.id === 'tour-title')) { end?.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === end) { first?.focus(); e.preventDefault(); }
    }
  }
}
