import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';

/** Shows a number and glides to each new value. The first value appears at once. */
@Component({ selector: 'app-count', template: `{{ text() }}`, styles: `:host { font-variant-numeric: tabular-nums; }` })
export class Count {
  readonly value = input<number | null>(null);
  readonly digits = input(0);

  private readonly shown = signal<number | null>(null);
  private frame = 0;
  private started = false;

  protected readonly text = computed(() => {
    const v = this.shown();
    return v === null ? 'Not available' : v.toLocaleString(undefined, { minimumFractionDigits: this.digits(), maximumFractionDigits: this.digits() });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
    effect(() => {
      const target = this.value();
      untracked(() => this.moveTo(target));
    });
  }

  private moveTo(target: number | null): void {
    cancelAnimationFrame(this.frame);
    const from = this.shown();
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!this.started || from === null || target === null || reduce || typeof requestAnimationFrame !== 'function') {
      this.started = true;
      this.shown.set(target);
      return;
    }
    const begin = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - begin) / 700);
      this.shown.set(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}
