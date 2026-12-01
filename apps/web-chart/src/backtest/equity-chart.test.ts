import type { EquityPointView } from '@aia/client-contract';
import { describe, expect, it } from 'vitest';

import { curvePaths } from './equity-chart.js';

const point = (time: number, equity: number, drawdown: number): EquityPointView => ({ time, equity, drawdown, drawdownPercent: 0 });

describe('curvePaths', () => {
  it('puts the lowest equity at the bottom and the highest at the top, by bar time', () => {
    // Three points an hour apart on a 200 x 100 area: 1,000 (bottom), 1,100 (top), 1,050 (middle).
    const out = curvePaths([point(0, 1_000, 0), point(3_600, 1_100, 0), point(7_200, 1_050, -50)], 200, 100, 40);
    expect(out.equity).toBe('M0 100 L100 0 L200 50');
    expect([out.min, out.max, out.deepest]).toEqual([1_000, 1_100, 50]);
  });

  it('spaces points by time, so a gap shows as one', () => {
    const out = curvePaths([point(0, 1, 0), point(100, 2, 0), point(1_000, 3, 0)], 1_000, 10, 10);
    expect(out.equity).toBe('M0 10 L100 5 L1000 0');
  });

  it('draws the drawdown down from the top, deepest at full strip height', () => {
    const out = curvePaths([point(0, 1_000, 0), point(10, 990, -10), point(20, 1_000, 0)], 20, 50, 40);
    expect(out.drawdown).toBe('M0 0 L0 0 L10 40 L20 0 L20 0 Z');
  });

  it('is empty, and flat without error, when there is nothing to draw', () => {
    expect(curvePaths([], 10, 10, 10).equity).toBe('');
    const flat = curvePaths([point(0, 5, 0), point(10, 5, 0)], 10, 10, 10);
    expect(flat.equity).toBe('M0 10 L10 10');
    expect(flat.deepest).toBe(0);
  });
});
