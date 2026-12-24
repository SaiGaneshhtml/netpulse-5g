import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, messageOf } from '../../core/auth.service';
import { Donut } from '../../ui/charts/donut';
import { Trend } from '../../ui/charts/trend';
import { Footer } from '../../ui/footer';
import { Brand } from '../../ui/brand';
import { Sky } from '../../ui/sky';
import { Tower } from '../../ui/tower';

/** How long to wait before saying that the server is waking up. */
const SLOW_MS = 4000;
const wave = (base: number, size: number, shift: number) => Array.from({ length: 40 }, (_, i) => base + Math.sin(i / 5 + shift) * size + Math.sin(i / 1.7 + shift * 3) * size * 0.35);

@Component({
  selector: 'app-landing',
  imports: [RouterLink, Brand, Donut, Footer, Sky, Tower, Trend],
  styleUrl: './landing.css',
  template: `
    <div class="scene">
      <app-sky />
      <header class="page bar">
        <app-brand />
        <a routerLink="/login" class="btn btn-quiet">Sign in</a>
      </header>

      <div class="page hero">
        <div class="copy">
          <h1 class="enter">See a 5G network's health in one look</h1>
          <p class="lead enter" style="--i: 1">Clear sky, all is well. A storm over a tower, something broke. Live charts show you what and where.</p>
          <div class="actions enter" style="--i: 2">
            <button type="button" class="btn btn-primary" (click)="viewDemo()" [disabled]="loading()">
              {{ loading() ? 'Opening demo' : 'View demo' }}
            </button>
            <a routerLink="/signup" class="btn btn-secondary">Create account</a>
          </div>
          <p class="small calm enter" style="--i: 3" role="status">{{ slow() ? 'Waking the free demo server. The first visit can take up to a minute.' : 'No sign-up needed. It runs on simulated demo data.' }}</p>
          @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
        </div>

        <div class="preview" aria-hidden="true" inert>
          <div class="card pv one enter" style="--i: 2"><app-trend [series]="lines" [times]="times" unit="Mbps" [zero]="true" [height]="8" /></div>
          <div class="card pv two enter" style="--i: 4"><app-donut [slices]="slices" label="devices" /></div>
        </div>
      </div>

      <div class="towers page" aria-hidden="true">
        <app-tower /><app-tower /><app-tower status="critical" /><app-tower /><app-tower />
      </div>
    </div>

    <main class="page">
      <section class="how" aria-labelledby="how-title">
        <h2 id="how-title">New here? Start in one minute</h2>
        <ol>
          <li><h3>View the demo</h3><p class="muted">Press "View demo" and look around. You don't need an account.</p></li>
          <li><h3>Look at the sky, then the charts</h3><p class="muted">The weather tells you if there is a problem. The charts, alarms and map tell you which site and why.</p></li>
          <li><h3>Create an account</h3><p class="muted">It's free, and lets you download the data as CSV.</p></li>
        </ol>
      </section>
      <p class="more muted">Every few minutes the simulator breaks something on purpose: a server overheats, a radio goes silent or too many people connect at once. Then it recovers. <a href="https://github.com/SaiGaneshhtml/netpulse-5g">See how it's built on GitHub.</a></p>
    </main>
    <app-footer />
  `
})
export class Landing {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly loading = signal(false);
  protected readonly slow = signal(false);
  protected readonly error = signal('');

  /** Example values for the picture. The real ones are inside the demo. */
  protected readonly times = Array.from({ length: 40 }, (_, i) => new Date(2026, 0, 1, 10, i * 1.5).toISOString());
  protected readonly lines = [{ name: 'Download', color: 'var(--s1)', values: wave(3000, 260, 0) }, { name: 'Upload', color: 'var(--s2)', values: wave(900, 120, 2) }];
  protected readonly slices = [['North', 180], ['East', 193], ['Central', 163], ['South', 157], ['West', 149]].map(([name, value], i) => ({ name: String(name), value: Number(value), color: `var(--s${i + 1})` }));

  protected viewDemo(): void {
    this.loading.set(true);
    this.error.set('');
    const timer = setTimeout(() => this.slow.set(true), SLOW_MS);
    this.auth.guest().subscribe({
      next: () => { clearTimeout(timer); void this.router.navigate(['/overview']); },
      error: (e: unknown) => {
        clearTimeout(timer);
        this.slow.set(false);
        this.loading.set(false);
        this.error.set(messageOf(e));
      }
    });
  }
}
