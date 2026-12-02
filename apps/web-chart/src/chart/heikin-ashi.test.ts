import { describe, expect, it } from 'vitest';

import { heikinAshi, nextHeikinAshi } from './heikin-ashi.js';

const bar = (time: number, open: number, high: number, low: number, close: number) => ({ time, open, high, low, close, volume: 7 });

describe('Heikin Ashi (UI-11)', () => {
  // Worked by hand.
  const bars = [bar(1, 10, 12, 9, 11), bar(2, 11, 13, 10, 12.5), bar(3, 12.5, 12.5, 8, 9)];

  it('the first bar: close is the mean of the four prices, open the mean of open and close', () => {
    // close (10+12+9+11)/4 = 10.5; open (10+11)/2 = 10.5; high max(12, 10.5, 10.5) = 12; low min(9, 10.5, 10.5) = 9
    expect(heikinAshi(bars)[0]).toEqual({ time: 1, open: 10.5, high: 12, low: 9, close: 10.5, volume: 7 });
  });

  it('later bars open on the middle of the previous Heikin Ashi bar', () => {
    const out = heikinAshi(bars);
    // bar 2: close (11+13+10+12.5)/4 = 11.625; open (10.5+10.5)/2 = 10.5; high 13; low min(10, 10.5, 11.625) = 10
    expect(out[1]).toEqual({ time: 2, open: 10.5, high: 13, low: 10, close: 11.625, volume: 7 });
    // bar 3: close (12.5+12.5+8+9)/4 = 10.5; open (10.5+11.625)/2 = 11.0625; high max(12.5, 11.0625, 10.5) = 12.5; low 8
    expect(out[2]).toEqual({ time: 3, open: 11.0625, high: 12.5, low: 8, close: 10.5, volume: 7 });
  });

  it('high and low always cover the open and close', () => {
    for (const b of heikinAshi(bars)) {
      expect(b.high).toBeGreaterThanOrEqual(Math.max(b.open, b.close));
      expect(b.low).toBeLessThanOrEqual(Math.min(b.open, b.close));
    }
  });

  it('one bar at a time gives the same as the whole series, and leaves the input alone', () => {
    const copy = JSON.stringify(bars);
    const whole = heikinAshi(bars);
    let previous: ReturnType<typeof bar> | undefined;
    const stepped = bars.map((b) => (previous = nextHeikinAshi(previous, b)));
    expect(stepped).toEqual(whole);
    expect(JSON.stringify(bars)).toBe(copy);
  });

  it('nothing in, nothing out', () => {
    expect(heikinAshi([])).toEqual([]);
  });
});
