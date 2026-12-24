import { Component, computed, input } from '@angular/core';
import { Status } from '../core/models';

const LABELS: Record<Status, string> = { healthy: 'Healthy', warning: 'Warning', critical: 'Critical' };

/** A status shown as an icon, a colour and a word, so colour is never the only signal. */
@Component({
  selector: 'app-status',
  template: `
    <span class="status" [class]="status()">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        @switch (status()) {
          @case ('healthy') { <path d="M3 8.5l3.2 3L13 4.5" /> }
          @case ('warning') { <path d="M8 2.2l6.3 11H1.7z" /><path d="M8 6.5v3.2M8 11.8v.1" /> }
          @default { <path d="M4 4l8 8M12 4l-8 8" /> }
        }
      </svg>
      {{ text() }}
    </span>
  `,
  styles: `
    .status { display: inline-flex; align-items: center; gap: var(--status-gap, 0.375rem); font-size: var(--status-size, 0.875rem); font-weight: 600; }
    .healthy svg { color: var(--ok); }
    .warning svg { color: var(--warn); }
    .critical svg { color: var(--crit); }
  `
})
export class StatusLabel {
  readonly status = input.required<Status>();
  protected readonly text = computed(() => LABELS[this.status()]);
}
