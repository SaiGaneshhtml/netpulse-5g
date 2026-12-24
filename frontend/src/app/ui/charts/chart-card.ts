import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';
import { TableData } from './scale';

let next = 0;

/** The frame around a chart: a title, one plain sentence, and the same numbers as a table. The chart draws itself when it scrolls into view. */
@Component({
  selector: 'app-chart-card',
  template: `
    <section class="card" [class.wait]="!seen()" [attr.aria-labelledby]="id">
      <header>
        <div>
          <h3 [id]="id">{{ title() }}</h3>
          @if (note()) { <p class="muted small">{{ note() }}</p> }
        </div>
        @if (table()) {
          <button type="button" class="swap" [attr.aria-pressed]="asTable()" (click)="asTable.set(!asTable())">{{ asTable() ? 'Chart' : 'Numbers' }}<span class="sr-only"> for {{ title() }}</span></button>
        }
      </header>
      <div class="body" [hidden]="asTable()"><ng-content /></div>
      @if (asTable()) {
        @if (table(); as t) {
          <div class="scroll" tabindex="0" role="region" [attr.aria-label]="title() + ' as a table'">
            <table>
              <thead><tr>@for (h of t.head; track $index) { <th scope="col">{{ h }}</th> }</tr></thead>
              <tbody>
                @for (row of t.rows; track $index) {
                  <tr>@for (cell of row; track $index) { @if ($first) { <th scope="row">{{ cell }}</th> } @else { <td>{{ cell }}</td> } }</tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </section>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .card { height: 100%; display: flex; flex-direction: column; gap: 0.875rem; padding: 1.125rem 1.25rem 1.25rem; }
    .wait { --play: paused; }
    header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
    h3 { font-size: 1.125rem; line-height: 1.3; font-weight: 700; }
    .swap { flex: none; min-height: 2rem; margin: -0.125rem -0.25rem 0 0; padding: 0 0.75rem; border: 0; border-radius: 999px; background: var(--surface-2); color: var(--ink-2); font-size: 0.8125rem; font-weight: 600; cursor: pointer; transition: background-color 160ms, color 160ms; }
    .swap:hover { background: var(--accent-soft); color: var(--accent); }
    .body { flex: 1; display: grid; align-content: center; min-width: 0; }
    .body[hidden] { display: none; }
    .scroll { max-height: 17rem; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
    th, td { padding: 0.375rem 0.75rem 0.375rem 0; text-align: right; border-bottom: 1px solid var(--line); white-space: nowrap; }
    th:first-child { text-align: left; font-weight: 600; }
    thead th { position: sticky; top: 0; background: var(--surface); color: var(--ink-2); font-weight: 600; }
  `
})
export class ChartCard {
  readonly title = input.required<string>();
  readonly note = input('');
  readonly table = input<TableData | null>(null);
  protected readonly id = `chart-${next++}`;
  protected readonly asTable = signal(false);
  protected readonly seen = signal(false);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof IntersectionObserver !== 'function') return this.seen.set(true);
      const watch = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) { this.seen.set(true); watch.disconnect(); }
      }, { threshold: 0.15 });
      watch.observe(host);
      destroy.onDestroy(() => watch.disconnect());
    });
  }
}
