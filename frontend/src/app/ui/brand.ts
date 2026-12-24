import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-brand',
  imports: [RouterLink],
  template: `
    <a routerLink="/" class="brand" aria-label="NetPulse 5G home">
      <img src="favicon.svg" alt="" width="28" height="28" />
      <span>NetPulse 5G</span>
    </a>
  `,
  styles: `
    .brand { display: inline-flex; align-items: center; gap: 0.5rem; white-space: nowrap; min-height: 2.75rem; font-weight: 700; font-size: 1.0625rem; color: var(--ink); text-decoration: none; }
  `
})
export class Brand {}
