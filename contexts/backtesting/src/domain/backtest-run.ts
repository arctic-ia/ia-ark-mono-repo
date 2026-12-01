// A backtest run for people (UI-06): the shared engine over bars and an
// indicator's drawn markers, plus the equity curve and drawdown the dashboard
// shows. Pure. The rules stay in backtest.ts (a run here gives exactly the same
// trades and totals as `backtest()` for the same signals); this adds only what
// the engine does not report: equity per bar, drawdown, and the entries.

import type { Bar, BarTime, Instrument } from '@aia/shared-kernel';

import type { BacktestConfig, BacktestResult, Side, Signal } from './backtest.js';
import { BacktestError, equityOf, startBacktest, stepBacktest, summarise } from './backtest.js';
import type { DrawnBar } from './indicator-parity.js';

/** Which sides a run may trade. The other side's signal then only closes the position. */
export type Directions = 'both' | 'long' | 'short';

export interface EquityPoint {
  readonly time: BarTime;
  /** At the bar's close, to the cent. */
  readonly equity: number;
  /** Equity minus its running peak; 0 or below. */
  readonly drawdown: number;
  /** The drawdown as a percentage of the running peak; 0 or below. */
  readonly drawdownPercent: number;
}

export interface BacktestRun {
  readonly result: BacktestResult;
  /** Thinned to at most `maxPoints`, keeping the first and last bar and each stretch's deepest drawdown. */
  readonly equity: readonly EquityPoint[];
  readonly finalEquity: number;
  /** The deepest drawdown over every bar (not only the kept points), as a positive amount and as a percentage of its peak. */
  readonly maxDrawdown: number;
  readonly maxDrawdownPercent: number;
}

/** Marker outputs an indicator draws for entries, by key (the same as `pnpm parity:indicators`). */
const ENTRY_KEYS: Readonly<Record<string, Side>> = { long: 'long', short: 'short' };

const cents = (value: number): number => {
  const rounded = Math.round(Number((value * 100).toPrecision(15))) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
};

/** True when the indicator draws at least one entry marker, by its output keys. */
export function drawsEntries(outputs: readonly { readonly key: string; readonly kind: string }[]): boolean {
  return outputs.some((o) => o.kind === 'marker' && o.key in ENTRY_KEYS);
}

/** The signals an indicator's drawn markers make: a `long` or `short` marker is an entry on that bar. */
export function entrySignals(drawn: readonly DrawnBar[], directions: Directions = 'both'): Signal[] {
  const signals: Signal[] = [];
  for (const bar of drawn) {
    for (const [key, side] of Object.entries(ENTRY_KEYS)) {
      const value = bar.values[key];
      if (value === null || value === undefined) continue;
      const allowed = directions === 'both' || directions === side;
      signals.push(allowed ? { time: bar.time, kind: 'enter', side } : { time: bar.time, kind: 'exit' });
    }
  }
  return signals;
}

/** Keep at most `max` points, always the first and last, and from each stretch its deepest drawdown (so no dip disappears). */
export function thinEquity(points: readonly EquityPoint[], max: number): EquityPoint[] {
  if (points.length <= max) return [...points];
  const buckets = Math.max(1, Math.floor((max - 2) / 2));
  const size = Math.ceil(points.length / buckets);
  const keep = new Set<number>([0, points.length - 1]);
  for (let start = 0; start < points.length; start += size) {
    const end = Math.min(points.length, start + size);
    let deepest = start;
    for (let i = start; i < end; i++) if ((points[i] as EquityPoint).drawdown < (points[deepest] as EquityPoint).drawdown) deepest = i;
    keep.add(deepest);
    keep.add(end - 1);
  }
  return [...keep].sort((a, b) => a - b).map((i) => points[i] as EquityPoint);
}

/**
 * Run the engine over `bars` with `signals`, reading equity after every bar.
 * Bars in time order; every signal on a bar time, in time order (as `backtest`).
 */
export function runWithEquity(
  instrument: Instrument,
  bars: readonly Bar[],
  signals: readonly Signal[],
  config: BacktestConfig,
  maxPoints = 1_000,
): BacktestRun {
  const barTimes = new Set(bars.map((bar) => bar.time as number));
  const signalsAt = new Map<number, Signal[]>();
  let previous = -Infinity;
  for (const signal of signals) {
    if (!barTimes.has(signal.time)) throw new BacktestError(`Signal at ${signal.time} is not on a bar`);
    if (signal.time < previous) throw new BacktestError(`Signals are not in time order at ${signal.time}`);
    previous = signal.time;
    const list = signalsAt.get(signal.time) ?? [];
    list.push(signal);
    signalsAt.set(signal.time, list);
  }

  let state = startBacktest(config);
  const all: EquityPoint[] = [];
  let peak = config.initialCapital;
  let maxDrawdown = 0;
  let maxDrawdownPercent = 0;
  let equity = config.initialCapital;
  for (const bar of bars) {
    state = stepBacktest(state, instrument, bar, signalsAt.get(bar.time));
    equity = equityOf(state, instrument);
    if (equity > peak) peak = equity;
    const drawdown = equity - peak;
    const drawdownPercent = peak > 0 ? (drawdown / peak) * 100 : 0;
    if (-drawdown > maxDrawdown) maxDrawdown = -drawdown;
    if (-drawdownPercent > maxDrawdownPercent) maxDrawdownPercent = -drawdownPercent;
    all.push({ time: bar.time, equity: cents(equity), drawdown: cents(drawdown), drawdownPercent: Math.round(drawdownPercent * 100) / 100 || 0 });
  }
  return {
    result: summarise(state, instrument),
    equity: thinEquity(all, maxPoints),
    finalEquity: cents(equity),
    maxDrawdown: cents(maxDrawdown),
    maxDrawdownPercent: Math.round(maxDrawdownPercent * 100) / 100,
  };
}
