import { Component, computed, input } from '@angular/core';

/** A small line showing how a value moved. The numbers are given as text next to it, so it is not the only source. */
@Component({
  selector: 'app-sparkline',
  template: `
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" role="img" [attr.aria-label]="label()">
      @if (path(); as d) { <path [attr.d]="d" fill="none" stroke="var(--chart)" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" /> }
    </svg>
  `,
  styles: `:host { display: block; } svg { display: block; width: 100%; height: var(--spark-h, 2rem); overflow: visible; transition: height 260ms cubic-bezier(0.22, 1, 0.36, 1); }`
})
export class Sparkline {
  readonly values = input.required<number[]>();
  readonly label = input('Trend over the last hour');

  protected readonly path = computed(() => {
    const values = this.values();
    if (values.length < 2) return '';
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    return values
      .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(2)} ${(22 - ((v - min) / span) * 20).toFixed(2)}`)
      .join('');
  });
}
