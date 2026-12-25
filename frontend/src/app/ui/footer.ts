import { LIVE } from '../core/sites';
import { Component } from '@angular/core';

@Component({
  selector: 'app-footer',
  template: `
    <footer class="page foot">
      <p>NetPulse 5G shows {{ realData ? 'live data from Open5GS' : 'simulated demo data' }}. Built in public: <a href="https://github.com/SaiGaneshhtml/netpulse-5g" rel="noopener">source on GitHub</a>.</p>
      <p>Map data &copy; <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> contributors.</p>
    </footer>
  `,
  styles: `
    .foot { display: grid; gap: 0.25rem; padding-block: 1.5rem 2rem; border-top: 1px solid var(--line); color: var(--ink-2); font-size: 0.875rem; }
    a { display: inline-block; min-height: 1.5rem; }
  `
})
export class Footer { protected readonly realData = LIVE; }
