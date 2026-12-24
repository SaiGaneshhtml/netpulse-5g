import { Component, computed, input, signal } from '@angular/core';
import { BarRow, BarSeries, format, niceTicks, tickText } from './scale';

/** Columns side by side, or stacked. One or more colours, with a legend when there is more than one. */
@Component({
  selector: 'app-bars',
  template: `
    @if (series().length > 1 || limit()) {
      <ul class="legend">
        @for (s of series(); track s.name) { <li><i [style.background]="s.color"></i>{{ s.name }}</li> }
        @if (limit(); as l) { <li><i class="dash"></i>{{ l.name }} {{ l.value }}{{ suffix() }}</li> }
      </ul>
    }
    <div class="frame" [style.height.rem]="height()">
      <div class="ticks" aria-hidden="true">@for (t of ticks(); track t.value) { <span [style.bottom.%]="t.at">{{ t.text }}</span> }</div>
      <div class="plot" role="img" [attr.aria-label]="summary()">
        @for (t of ticks(); track t.value) { <span class="grid" [style.bottom.%]="t.at"></span> }
        @if (limit(); as l) { <span class="limit" [style.bottom.%]="(l.value / max()) * 100"></span> }
        <div class="columns">
          @for (r of view(); track r.label; let i = $index) {
            <div class="slot" [class.on]="hover() === i" (pointerenter)="hover.set(i)" (pointerleave)="hover.set(null)">
              <div class="group" [class.stacked]="stacked()">
                @for (b of r.bars; track b.name) { <span class="bar" [style.height.%]="b.size" [style.background]="b.color" [style.--i]="i"></span> }
              </div>
              @if (hover() === i) {
                <div class="tip" [class.flip]="i >= view().length / 2"><span class="when">{{ r.title }}</span>
                  @for (b of r.bars; track b.name) { <span class="row"><i [style.background]="b.color"></i>{{ b.name }}<b>{{ b.text }}{{ suffix() }}</b></span> }
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
    <div class="names" aria-hidden="true">@for (r of view(); track r.label; let i = $index) { <span [class.skip]="i % every()">{{ r.label }}</span> }</div>
  `,
  styleUrl: './bars.css'
})
export class Bars {
  readonly rows = input.required<BarRow[]>();
  readonly series = input.required<BarSeries[]>();
  readonly unit = input('');
  readonly digits = input(0);
  readonly height = input(13);
  readonly stacked = input(false);
  readonly limit = input<{ name: string; value: number } | null>(null);
  /** Show every nth name under the columns, for long time scales. */
  readonly every = input(1);
  readonly name = input('Bars');
  protected readonly hover = signal<number | null>(null);
  protected readonly suffix = computed(() => (this.unit() === '%' ? '%' : this.unit() ? ` ${this.unit()}` : ''));

  private readonly range = computed(() => {
    const tops = this.rows().map(r => (this.stacked() ? r.values.reduce((a, b) => a + b, 0) : Math.max(0, ...r.values)));
    const max = Math.max(this.limit()?.value ?? 0, ...tops);
    // Whole things such as alarms need whole ticks.
    return niceTicks(0, max || 1).filter(t => this.digits() > 0 || max > 4 || Number.isInteger(t));
  });
  protected readonly max = computed(() => this.range().at(-1) || 1);
  protected readonly ticks = computed(() => this.range().map(value => ({ value, at: (value / this.max()) * 100, text: tickText(value) + (this.unit() === '%' ? '%' : '') })));
  protected readonly view = computed(() => this.rows().map(r => ({
    label: r.label, title: r.title ?? r.label,
    bars: this.series().map((s, i) => ({ ...s, size: ((r.values[i] ?? 0) / this.max()) * 100, text: format(r.values[i] ?? 0, this.digits()) }))
  })));
  protected readonly summary = computed(() => `${this.name()}: ${this.view().map(r => `${r.title}, ${r.bars.map(b => `${b.name} ${b.text}${this.suffix()}`).join(', ')}`).join('; ')}`);
}
