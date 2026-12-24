/** Works out the sky for a date and time: where the sun or moon is, how full the moon is, and the colours. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Latitude of the demo sites. It makes the days a little longer in June and shorter in December. */
const LATITUDE = 13;
/** Time between two new moons, counted from a known one. */
const MOON_CYCLE = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

export interface Daylight {
  dark: boolean;
  body: 'sun' | 'moon';
  /** How far across the sky, from 0 (just risen) to 1 (about to set). */
  progress: number;
  /** 0 is new, 0.5 is full, 1 is new again. */
  moon: number;
  top: string;
  bottom: string;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Sunrise and sunset as hours on the clock, for the day of the year. */
export function sunHours(date: Date): { rise: number; set: number } {
  const start = new Date(date.getFullYear(), 0, 1);
  const day = Math.floor((date.getTime() - start.getTime()) / DAY);
  const tilt = radians(-23.44) * Math.cos(((day + 10) / 365.25) * 2 * Math.PI);
  const half = (Math.acos(-Math.tan(radians(LATITUDE)) * Math.tan(tilt)) * 12) / Math.PI;
  return { rise: 12 - half, set: 12 + half };
}

export function moonPhase(date: Date): number {
  const age = ((date.getTime() - NEW_MOON) / DAY / MOON_CYCLE) % 1;
  return age < 0 ? age + 1 : age;
}

type Stop = [hour: number, top: string, bottom: string];

function mix(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map(i => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t).toString(16).padStart(2, '0')).join('');
}

function colours(stops: Stop[], hour: number): { top: string; bottom: string } {
  const next = Math.max(1, stops.findIndex(s => s[0] >= hour));
  const [a, b] = [stops[next - 1], stops[next]];
  const t = Math.max(0, Math.min(1, (hour - a[0]) / (b[0] - a[0])));
  return { top: mix(a[1], b[1], t), bottom: mix(a[2], b[2], t) };
}

export function daylight(date: Date): Daylight {
  const { rise, set } = sunHours(date);
  const hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const dark = hour < rise - 0.4 || hour >= set + 0.4;
  const up = hour >= rise - 0.4 && hour < set + 0.4;
  // After midnight, keep counting from the evening before.
  const night = hour < 12 ? hour + 24 : hour;
  const progress = up ? (hour - rise) / (set - rise) : (night - set) / (24 - (set - rise));

  const sky = dark
    ? colours([
        [set + 0.4, '#2d2660', '#86507a'], [set + 1.6, '#0f1c45', '#31508f'], [24, '#070e26', '#1c3069'],
        [rise + 24 - 1.6, '#0f1c45', '#31508f'], [rise + 24 - 0.4, '#33306e', '#91607f']
      ], night)
    : colours([
        [rise - 0.4, '#e9a9b8', '#ffdcc0'], [rise + 0.4, '#f9c3a0', '#fff0d6'], [rise + 1.8, '#86cbf6', '#e6f5ff'], [12, '#6fc0f7', '#dff2ff'],
        [set - 1.8, '#7cc3f4', '#ffeed3'], [set - 0.4, '#f7ab8a', '#ffe2b4'], [set + 0.4, '#dc9dbd', '#ffcfa6']
      ], hour);

  return { dark, body: up ? 'sun' : 'moon', progress: Math.max(0, Math.min(1, progress)), moon: moonPhase(date), ...sky };
}

/** The lit part of the moon as an SVG path in a 100 by 100 box. */
export function moonPath(phase: number): string {
  const growing = phase < 0.5;
  const bulge = Math.cos(phase * 2 * Math.PI) * 50;
  // The outer edge is half a circle. The inner edge is half an ellipse that bends one way before half moon and the other way after.
  const inner = growing === bulge > 0 ? 0 : 1;
  return `M50 0A50 50 0 0 ${growing ? 1 : 0} 50 100A${Math.abs(bulge).toFixed(2)} 50 0 0 ${inner} 50 0Z`;
}
