// Hand-worked: every expected number is worked out from the bars in the test.

import type { Bar, BarTime, Instrument } from '@aia/shared-kernel';
import { barTime, price, volume } from '@aia/shared-kernel';
import { describe, expect, it } from 'vitest';

import type { BacktestConfig, Signal } from './backtest.js';
import { backtest } from './backtest.js';
import type { EquityPoint } from './backtest-run.js';
import { drawsEntries, entrySignals, runWithEquity, thinEquity } from './backtest-run.js';

const btc: Instrument = { symbol: 'BTCUSD', kind: 'crypto', venue: 'test', timeZone: 'UTC', priceScale: 2, volumeScale: 8 };
const T0 = 1_731_000_000;
const t = (i: number): BarTime => barTime(T0 + i * 60);
const cents = (dollars: number) => price(Math.round(dollars * 100));

function bars(...ohlc: [number, number, number, number][]): Bar[] {
  return ohlc.map(([o, h, l, c], i) => ({ time: t(i), open: cents(o), high: cents(h), low: cents(l), close: cents(c), volume: volume(1) }));
}
const config: BacktestConfig = { initialCapital: 1_000, sizing: { kind: 'fixed', quantity: 1 }, commissionPercent: 0 };

// A long signalled at bar 0 fills at bar 1's open (100); an exit signalled at bar 3 fills at bar 4's open (96).
const series = bars([100, 101, 99, 100], [100, 102, 100, 101], [101, 103, 100, 102], [102, 102, 95, 96], [96, 97, 95, 96]);
const signals: Signal[] = [
  { time: t(0), kind: 'enter', side: 'long' },
  { time: t(3), kind: 'exit' },
];

describe('runWithEquity', () => {
  it('reads equity after every bar: flat, marked to the close while open, then realised', () => {
    const run = runWithEquity(btc, series, signals, config);
    expect(run.equity.map((p) => p.equity)).toEqual([1_000, 1_001, 1_002, 996, 996]);
    expect(run.finalEquity).toBe(996);
  });

  it('measures drawdown from the running peak, in amount and percent', () => {
    const run = runWithEquity(btc, series, signals, config);
    expect(run.equity.map((p) => p.drawdown)).toEqual([0, 0, 0, -6, -6]);
    // 6 below a peak of 1,002 is 0.5988%, shown to 2 places.
    expect(run.equity[3]?.drawdownPercent).toBe(-0.6);
    expect(run.maxDrawdown).toBe(6);
    expect(run.maxDrawdownPercent).toBe(0.6);
  });

  it('gives exactly the engine\'s trades and totals for the same signals', () => {
    const direct = backtest(btc, series, signals, config);
    const run = runWithEquity(btc, series, signals, config);
    expect(run.result).toEqual(direct);
    expect(run.result.totals.netProfit).toBe(-4);
    expect(run.finalEquity).toBe(config.initialCapital + direct.totals.netProfit);
  });

  it('shows no trades and flat equity when nothing signals', () => {
    const run = runWithEquity(btc, series, [], config);
    expect(run.result.trades).toEqual([]);
    expect(run.equity.every((p) => p.equity === 1_000 && p.drawdown === 0)).toBe(true);
    expect(run.maxDrawdown).toBe(0);
  });

  it('refuses a signal that is not on a bar, as the engine does', () => {
    expect(() => runWithEquity(btc, series, [{ time: barTime(T0 + 1), kind: 'exit' }], config)).toThrow(/not on a bar/);
  });
});

describe('entrySignals', () => {
  const marker = { side: 'below', price: 1 };
  const drawn = [
    { time: t(0), values: { sma: 1, long: marker, short: null } },
    { time: t(1), values: { sma: 2, long: null, short: marker } },
    { time: t(2), values: { sma: 3 } },
  ];

  it('turns long and short markers into entries', () => {
    expect(entrySignals(drawn)).toEqual([
      { time: t(0), kind: 'enter', side: 'long' },
      { time: t(1), kind: 'enter', side: 'short' },
    ]);
  });

  it('with one direction only, the other side\'s marker closes the position instead of opening one', () => {
    expect(entrySignals(drawn, 'long')).toEqual([
      { time: t(0), kind: 'enter', side: 'long' },
      { time: t(1), kind: 'exit' },
    ]);
    expect(entrySignals(drawn, 'short')).toEqual([
      { time: t(0), kind: 'exit' },
      { time: t(1), kind: 'enter', side: 'short' },
    ]);
  });

  it('knows whether an indicator draws entries at all', () => {
    expect(drawsEntries([{ key: 'sma', kind: 'line' }, { key: 'long', kind: 'marker' }])).toBe(true);
    expect(drawsEntries([{ key: 'rsi', kind: 'line' }])).toBe(false);
    expect(drawsEntries([{ key: 'long', kind: 'line' }])).toBe(false);
  });
});

describe('thinEquity', () => {
  const curve = (n: number, dip: number): EquityPoint[] =>
    Array.from({ length: n }, (_, i) => ({ time: t(i), equity: 1_000, drawdown: i === dip ? -50 : 0, drawdownPercent: i === dip ? -5 : 0 }));

  it('keeps everything when it already fits', () => {
    expect(thinEquity(curve(5, 2), 10)).toHaveLength(5);
  });

  it('keeps the first and last points and the deepest dip, however thin', () => {
    const thin = thinEquity(curve(10_000, 6_543), 100);
    expect(thin.length).toBeLessThanOrEqual(100);
    expect(thin[0]?.time).toBe(t(0));
    expect(thin.at(-1)?.time).toBe(t(9_999));
    expect(thin.some((p) => p.drawdown === -50)).toBe(true);
    expect(thin.map((p) => p.time)).toEqual([...thin.map((p) => p.time)].sort((a, b) => a - b));
  });
});
