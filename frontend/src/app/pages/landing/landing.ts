import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, messageOf } from '../../core/auth.service';
import { Footer } from '../../ui/footer';
import { Brand } from '../../ui/brand';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, Brand, Footer],
  template: `
    <header class="page bar">
      <app-brand />
      <a routerLink="/login" class="btn btn-quiet">Sign in</a>
    </header>

    <main class="page hero">
      <div class="copy">
        <p class="pill enter" style="--i: 0"><span class="live" aria-hidden="true"></span> Demo data, updated every 5 seconds</p>
        <h1 class="enter" style="--i: 1">Watch a 5G network's <span class="grad-text">health, live</span></h1>
        <p class="lead muted enter" style="--i: 2">KPIs, alarms and hardware for a 5G network in one place. This version runs on simulated demo data.</p>

        <div class="actions enter" style="--i: 3">
          <button type="button" class="btn btn-primary" (click)="viewDemo()" [disabled]="loading()">
            {{ loading() ? 'Opening demo' : 'View demo' }}
          </button>
          <a routerLink="/signup" class="btn btn-secondary">Create account</a>
        </div>
        @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      </div>

      <div class="preview enter" style="--i: 2" aria-hidden="true">
        <div class="card pv main">
          <span class="small muted">Registration success</span>
          <strong class="num">99.12%</strong>
          <svg viewBox="0 0 100 30" preserveAspectRatio="none"><path class="a" d="M0 20 L12 16 L24 19 L36 11 L48 14 L60 8 L72 12 L84 6 L100 9 L100 30 L0 30Z" /><path class="l" d="M0 20 L12 16 L24 19 L36 11 L48 14 L60 8 L72 12 L84 6 L100 9" /></svg>
        </div>
        <div class="card pv float one"><span class="small muted">Sites</span><strong>5 of 5 healthy</strong></div>
        <div class="card pv float two"><span class="small muted">Downlink</span><strong>624 Mbps</strong></div>
      </div>

      <section class="how" aria-labelledby="how-title">
        <h2 id="how-title">New here? Start in one minute</h2>
        <p class="muted">NetPulse 5G shows if a mobile network is healthy, and what is wrong when it is not.</p>
        <ol>
          <li class="card"><span class="n" aria-hidden="true">1</span><h3>View the demo</h3><p class="muted">No sign-up. Click "View demo" and look around.</p></li>
          <li class="card"><span class="n" aria-hidden="true">2</span><h3>Click a tile</h3><p class="muted">Every KPI opens a full graph. Alarms and the map show what is wrong.</p></li>
          <li class="card"><span class="n" aria-hidden="true">3</span><h3>Create an account</h3><p class="muted">Free. Download your data as CSV and save your settings.</p></li>
        </ol>
      </section>

      <ul class="facts">
        <li class="card lift"><h2>Live</h2><p class="muted">Numbers refresh every 5 seconds.</p></li>
        <li class="card lift"><h2>Faults to watch</h2><p class="muted">Overheating, a radio going down and heavy load raise alarms, then clear.</p></li>
        <li class="card lift"><h2>Built in public</h2><p class="muted"><a href="https://github.com/SaiGaneshhtml/netpulse-5g">Follow the project on GitHub.</a></p></li>
      </ul>
    </main>
    <app-footer />
  `,
  styles: `
    .bar { display: flex; align-items: center; justify-content: space-between; min-height: 4rem; }
    .hero { display: grid; gap: 2rem; padding-block: 2rem 4rem; align-items: center; }
    .copy { display: grid; gap: 1.25rem; align-content: start; }
    .copy > * { max-width: 40rem; }
    .pill { display: inline-flex; align-items: center; gap: 0.5rem; width: fit-content; padding: 0.25rem 0.875rem; border-radius: 999px; background: var(--surface); border: 1px solid var(--line); font-size: 0.875rem; font-weight: 600; color: var(--ink-2); }
    .live { position: relative; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--ok); }
    .live::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: var(--ok); animation: pulse-ring 1.8s ease-out infinite; }
    .lead { font-size: 1.125rem; max-width: 34rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }
    h1 { font-size: 2.5rem; letter-spacing: -0.02em; }
    .preview { position: relative; min-height: 15rem; }
    .pv { padding: 1rem; display: grid; gap: 0.25rem; }
    .main { max-width: 22rem; margin-inline: auto; }
    .num { font-size: 2.25rem; line-height: 1.1; }
    .main svg { width: 100%; height: 5rem; margin-top: 0.5rem; overflow: visible; }
    .main .a { fill: var(--accent-soft); }
    .main .l { fill: none; stroke: var(--chart); stroke-width: 2.5; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
    .main svg { animation: reveal 1600ms 300ms var(--ease) both; }
    .float { position: absolute; width: 9.5rem; animation: bob 6s ease-in-out infinite; }
    .float.one { left: -0.5rem; bottom: -1.5rem; } .float.two { right: -0.5rem; top: -1.75rem; animation-delay: -3s; }
    .how { display: grid; gap: 0.5rem; margin-top: 1rem; }
    .how ol { display: grid; gap: 0.75rem; margin-top: 0.75rem; }
    .how li { display: grid; gap: 0.25rem; padding: 1.125rem; }
    .n { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: var(--grad); color: #fff; font-weight: 700; }
    .facts { display: grid; gap: 0.75rem; margin-top: 1rem; }
    .facts li { display: grid; gap: 0.25rem; padding: 1.125rem; }
    @keyframes reveal { from { clip-path: inset(-10% 100% -10% 0); } to { clip-path: inset(-10% -5% -10% 0); } }
    @keyframes bob { 50% { transform: translateY(-8px); } }
    @media (min-width: 56rem) {
      .hero { grid-template-columns: 1.1fr 0.9fr; padding-block: 3.5rem 6rem; gap: 3rem; }
      .how { grid-column: 1 / -1; }
      .how ol { grid-template-columns: repeat(3, 1fr); }
      .facts { grid-column: 1 / -1; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-top: 2rem; }
      h1 { font-size: 3.5rem; }
    }
  `
})
export class Landing {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected viewDemo(): void {
    this.loading.set(true);
    this.error.set('');
    this.auth.guest().subscribe({
      next: () => void this.router.navigate(['/overview']),
      error: (e: unknown) => {
        this.loading.set(false);
        this.error.set(messageOf(e));
      }
    });
  }
}
