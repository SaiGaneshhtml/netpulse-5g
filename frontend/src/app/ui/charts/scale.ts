/** A named, coloured set of values. */
export interface Series { name: string; color: string; values: (number | null)[] }
export interface Slice { name: string; color: string; value: number }
export interface BarSeries { name: string; color: string }
export interface BarRow { label: string; values: number[]; title?: string }
export interface TableData { head: string[]; rows: (string | number)[][] }

/** Round tick values that cover min to max, about `count` of them. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) max = min + 1;
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let i = Math.floor(min / step + 1e-9); ; i++) {
    const tick = Number((i * step).toPrecision(12));
    ticks.push(tick);
    if (tick >= max - step * 1e-6) return ticks;
  }
}

export function format(value: number, digits = 0): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
/** Tick labels: only the decimals they need. */
export function tickText(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}
