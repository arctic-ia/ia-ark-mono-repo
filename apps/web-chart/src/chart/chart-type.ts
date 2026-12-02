// The chart type (UI-11): candles, a line of the closes, or Heikin Ashi bars
// (heikin-ashi.ts). Kept in the browser per account, like the drawings
// (decision record T-10); one setting for every chart.

import type { KeyValueStorage } from './drawing-store.js';

export const CHART_TYPES = [
  { type: 'candles', label: 'Candles' },
  { type: 'line', label: 'Line' },
  { type: 'heikin-ashi', label: 'Heikin Ashi' },
] as const;

export type ChartType = (typeof CHART_TYPES)[number]['type'];

export const isChartType = (value: unknown): value is ChartType => CHART_TYPES.some((t) => t.type === value);

export class ChartTypeStore {
  constructor(
    private readonly storage: () => KeyValueStorage | undefined,
    private readonly owner: string,
  ) {}

  private get key(): string {
    return `aia.charttype.v1.${this.owner}`;
  }

  /** The saved type; candles when none is saved or storage is unavailable. */
  load(): ChartType {
    try {
      const raw = this.storage()?.getItem(this.key);
      return isChartType(raw) ? raw : 'candles';
    } catch {
      return 'candles';
    }
  }

  save(type: ChartType): void {
    try {
      const storage = this.storage();
      if (type === 'candles') storage?.removeItem(this.key);
      else storage?.setItem(this.key, type);
    } catch {
      // Storage can refuse; the type then lasts for this page only.
    }
  }
}
