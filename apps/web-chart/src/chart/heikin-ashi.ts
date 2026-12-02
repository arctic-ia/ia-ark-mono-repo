// Heikin Ashi bars (UI-11), computed in the browser from the bars on the
// chart and never stored: bars on the server, in the cache and in the series
// stay raw. For each bar:
//   close = (open + high + low + close) / 4
//   open  = (previous Heikin Ashi open + previous Heikin Ashi close) / 2   (the first bar: (open + close) / 2)
//   high  = the highest of the bar's high, Heikin Ashi open and Heikin Ashi close
//   low   = the lowest of the bar's low, Heikin Ashi open and Heikin Ashi close
// The values depend on every bar before, so the first bar loaded is the seed;
// a different seed changes later bars by half as much with each bar, so the
// difference is gone within about ten bars. Pure.

export interface PriceBar {
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
}

/** One bar, given the previous Heikin Ashi bar (none for the first). Other fields (time, volume) are kept. */
export function nextHeikinAshi<T extends PriceBar>(previous: PriceBar | undefined, bar: T): T {
  const close = (bar.open + bar.high + bar.low + bar.close) / 4;
  const open = previous === undefined ? (bar.open + bar.close) / 2 : (previous.open + previous.close) / 2;
  return { ...bar, open, close, high: Math.max(bar.high, open, close), low: Math.min(bar.low, open, close) };
}

/** A whole series, oldest first. */
export function heikinAshi<T extends PriceBar>(bars: readonly T[]): T[] {
  const out: T[] = [];
  for (const bar of bars) out.push(nextHeikinAshi(out.at(-1), bar));
  return out;
}
