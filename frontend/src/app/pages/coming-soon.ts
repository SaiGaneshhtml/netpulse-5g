import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-coming-soon',
  imports: [RouterLink],
  template: `
    <section class="card box">
      <h1>{{ title }}</h1>
      <p class="muted">This screen is part of the next build step. Its data is already available from the server.</p>
      <a routerLink="/overview" class="btn btn-secondary">Back to Overview</a>
    </section>
  `,
  styles: `.box { display: grid; gap: 0.75rem; justify-items: start; padding: 1.5rem; max-width: 36rem; }`
})
export class ComingSoon {
  protected readonly title = inject(ActivatedRoute).snapshot.data['title'] as string;
}
