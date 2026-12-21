import { Component, ElementRef, effect, input, output, viewChild, afterNextRender, DestroyRef, inject } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { Status } from '../core/models';

export interface MapNode { id: string; name: string; latitude: number; longitude: number; status: Status; servers: number; radios: number }

const MARK: Record<Status, string> = { healthy: '✓', warning: '!', critical: '×' };

/** A real street map (OpenStreetMap) with one pin per site. If it cannot load, the page shows a simple drawn map instead. */
@Component({
  selector: 'app-site-map',
  template: `<div #host class="sitemap" role="region" aria-label="Street map of the demo sites. Use Tab to move between pins."></div>`,
  styles: `:host { display: block; } .sitemap { height: 22rem; border-radius: var(--radius); overflow: hidden; background: var(--surface-2); isolation: isolate; }`
})
export class SiteMap {
  readonly nodes = input.required<MapNode[]>();
  readonly selected = input<string | null>(null);
  readonly picked = output<string>();
  readonly failed = output<void>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private lib?: typeof Leaflet;
  private map?: Leaflet.Map;
  private readonly markers = new Map<string, Leaflet.Marker>();
  private fitted = false;
  private resizer?: ResizeObserver;

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.resizer?.disconnect(); this.map?.remove(); });
    afterNextRender(async () => {
      try {
        // Leaflet is a CommonJS package, so a production build puts it under `default`.
        const module = (await import('leaflet')) as typeof Leaflet & { default?: typeof Leaflet };
        this.lib = module.default ?? module;
        const L = this.lib;
        this.map = L.map(this.host().nativeElement, { zoomControl: true, scrollWheelZoom: false, attributionControl: true }).setView([12.9716, 77.5946], 12);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(this.map);
        // The map must know its real size, or it only draws part of the tiles.
        this.resizer = new ResizeObserver(() => this.map?.invalidateSize());
        this.resizer.observe(this.host().nativeElement);
        this.sync();
      } catch (error) {
        console.warn('The street map could not start, so the drawn map is shown instead.', error);
        this.failed.emit();
      }
    });
    effect(() => { this.nodes(); this.selected(); this.sync(); });
  }

  private icon(n: MapNode, on: boolean): Leaflet.DivIcon {
    return this.lib!.divIcon({
      className: 'site-pin-wrap',
      iconSize: [120, 56],
      iconAnchor: [60, 20],
      html: `<span class="site-pin ${n.status}${on ? ' on' : ''}"><i></i><b>${MARK[n.status]}</b></span><span class="site-tag">${n.name.replace(/[<>&]/g, '')}</span>`
    });
  }

  private sync(): void {
    const L = this.lib, map = this.map;
    if (!L || !map) return;
    const sel = this.selected();
    for (const n of this.nodes()) {
      const text = `${n.name}: ${n.status}. ${n.servers} servers, ${n.radios} radios. Click to focus.`;
      let m = this.markers.get(n.id);
      if (!m) {
        m = L.marker([n.latitude, n.longitude], { icon: this.icon(n, n.id === sel), title: text, alt: text, keyboard: true }).addTo(map);
        m.on('click', () => this.picked.emit(n.id));
        m.bindTooltip(`${n.name} · ${n.status}`, { direction: 'top', offset: [0, -18] });
        this.markers.set(n.id, m);
      } else {
        m.setIcon(this.icon(n, n.id === sel));
      }
    }
    const nodes = this.nodes();
    if (!nodes.length) return;
    const picked = nodes.find(n => n.id === sel);
    if (picked) map.flyTo([picked.latitude, picked.longitude], 14, { duration: 0.8 });
    else if (!this.fitted || sel === null) {
      map.fitBounds(L.latLngBounds(nodes.map(n => [n.latitude, n.longitude] as [number, number])), { padding: [60, 60], animate: this.fitted });
      this.fitted = true;
    }
  }
}
