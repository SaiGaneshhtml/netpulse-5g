import { Component, DestroyRef, OnInit, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { messageOf } from '../../core/auth.service';
import { DataService, Fault, FaultType, Hardware } from '../../core/data.service';

const TYPES: { id: FaultType; name: string; hint: string; kind: 'server' | 'radio' | 'site' }[] = [
  { id: 'server_overheat', name: 'Server overheats', hint: 'Temperature and CPU climb, latency rises.', kind: 'server' },
  { id: 'radio_down', name: 'Radio goes down', hint: 'A cell goes off air, so availability and throughput drop.', kind: 'radio' },
  { id: 'high_load', name: 'High load', hint: 'Capacity use climbs and sessions start to fail across a whole site.', kind: 'site' }
];

/** Admin-only. Starts a demo fault so every screen can be seen reacting at once. */
@Component({
  selector: 'app-fault-panel',
  styles: `
    .panel { display: grid; gap: 1rem; padding: 1.25rem; }
    .types { display: grid; gap: 0.5rem; }
    .type { text-align: left; padding: 0.75rem 1rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); cursor: pointer; display: grid; transition: border-color 180ms, background-color 180ms; }
    .type:hover { border-color: var(--accent); }
    .type[aria-pressed='true'] { border-color: var(--accent); background: var(--accent-soft); }
    .type strong { font-size: 0.9375rem; } .type span { font-size: 0.8125rem; color: var(--ink-2); }
    .row { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
    .active li { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.5rem 0; border-top: 1px solid var(--line); }
    @media (min-width: 48rem) { .types { grid-template-columns: repeat(3, 1fr); } }
  `,
  template: `
    <section class="card panel" aria-labelledby="fault-title">
      <div>
        <h2 id="fault-title">Demo fault simulator</h2>
        <p class="muted small">Admin only. Start a fault and watch the KPIs, alarms and hardware change together. Faults you start stay until somebody clears them here or through Agent 5G.</p>
      </div>
      <div class="types" role="group" aria-label="Fault type">
        @for (t of types; track t.id) {
          <button type="button" class="type" [attr.aria-pressed]="type() === t.id" (click)="type.set(t.id); target.set('')"><strong>{{ t.name }}</strong><span>{{ t.hint }}</span></button>
        }
      </div>
      <div class="row">
        <label class="sr-only" for="fault-target">Target</label>
        <select id="fault-target" class="select" [value]="target()" (change)="target.set($any($event.target).value)">
          <option value="">Pick a {{ kind() }}</option>
          @for (o of options(); track o.id) { <option [value]="o.id" [selected]="o.id === target()">{{ o.name }}</option> }
        </select>
        <button type="button" class="btn btn-primary" (click)="start()" [disabled]="!target() || busy()">{{ busy() ? 'Starting' : 'Start fault' }}</button>
      </div>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @if (faults().length) {
        <ul class="active" aria-label="Active faults">
          @for (f of faults(); track f.id) {
            <li><span>{{ label(f.type) }} on {{ name(f.target) }} <span class="muted small">({{ f.source === 'admin' ? 'started by an admin' : f.source === 'visitor' ? 'started by a visitor' : 'automatic' }})</span></span>
              <button type="button" class="btn btn-secondary" (click)="clear(f)">Clear</button></li>
          }
        </ul>
      }
    </section>
  `
})
export class FaultPanel implements OnInit {
  private readonly data = inject(DataService);
  private readonly destroyRef = inject(DestroyRef);
  readonly changed = output<void>();
  protected readonly types = TYPES;
  protected readonly type = signal<FaultType>('server_overheat');
  protected readonly target = signal('');
  protected readonly faults = signal<Fault[]>([]);
  protected readonly hardware = signal<Hardware | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly kind = computed(() => TYPES.find(t => t.id === this.type())!.kind);
  protected readonly options = computed(() => {
    const h = this.hardware();
    return (this.kind() === 'server' ? h?.servers : this.kind() === 'radio' ? h?.radios : h?.sites) ?? [];
  });

  ngOnInit(): void {
    this.data.hardware().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(h => this.hardware.set(h));
    this.reload();
  }

  /** Called by the page on every live update so automatic faults show up too. */
  reload(): void {
    this.data.faults().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: f => this.faults.set(f), error: () => undefined });
  }

  protected label(type: FaultType): string { return TYPES.find(t => t.id === type)?.name ?? type; }
  protected name(id: string): string {
    const h = this.hardware();
    return h?.servers.find(s => s.id === id)?.name ?? h?.radios.find(r => r.id === id)?.name ?? h?.sites.find(s => s.id === id)?.name ?? id;
  }

  protected start(): void {
    this.busy.set(true);
    this.error.set('');
    this.data.trigger(this.type(), this.target()).subscribe({
      next: () => { this.busy.set(false); this.target.set(''); this.reload(); this.changed.emit(); },
      error: (e: unknown) => { this.busy.set(false); this.error.set(messageOf(e)); }
    });
  }

  protected clear(fault: Fault): void {
    this.data.clear(fault.id).subscribe({ next: () => { this.reload(); this.changed.emit(); }, error: (e: unknown) => this.error.set(messageOf(e)) });
  }
}
