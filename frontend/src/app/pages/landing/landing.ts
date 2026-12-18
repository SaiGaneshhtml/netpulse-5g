import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, messageOf } from '../../core/auth.service';
import { Brand } from '../../ui/brand';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, Brand],
  template: `
    <header class="page bar">
      <app-brand />
      <a routerLink="/login" class="btn btn-quiet">Sign in</a>
    </header>

    <main class="page hero">
      <h1>Watch a 5G network's health, live</h1>
      <p class="lead muted">KPIs, alarms and hardware for a 5G network in one place. This version runs on simulated demo data.</p>

      <div class="actions">
        <button type="button" class="btn btn-primary" (click)="viewDemo()" [disabled]="loading()">
          {{ loading() ? 'Opening demo' : 'View demo' }}
        </button>
        <a routerLink="/signup" class="btn btn-secondary">Create account</a>
      </div>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }

      <ul class="facts">
        <li><h2>Live</h2><p class="muted">Numbers refresh every 5 seconds.</p></li>
        <li><h2>Faults to watch</h2><p class="muted">Overheating, a radio going down and heavy load raise alarms, then clear.</p></li>
        <li><h2>Built in public</h2><p class="muted"><a href="https://github.com/SaiGaneshhtml/netpulse-5g">Follow the project on GitHub.</a></p></li>
      </ul>
    </main>
  `,
  styles: `
    .bar { display: flex; align-items: center; justify-content: space-between; min-height: 4rem; }
    .hero { display: grid; gap: 1.25rem; padding-block: 3rem 4rem; }
    .hero > * { max-width: 44rem; }
    .facts li { display: grid; gap: 0.25rem; }
    .lead { font-size: 1.125rem; max-width: 36rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }
    .facts { display: grid; gap: 1.25rem; margin-top: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--line); }
    h1 { font-size: 2.25rem; }
    @media (min-width: 48rem) {
      .hero { padding-block: 5rem 6rem; }
      h1 { font-size: 3rem; }
      .facts { grid-template-columns: repeat(3, 1fr); }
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
