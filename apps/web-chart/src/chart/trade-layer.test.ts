import type { BacktestTradeView } from '@aia/client-contract';
import type { OverlayCreate } from 'klinecharts';
import { describe, expect, it } from 'vitest';

import type { TradeChart } from './trade-layer.js';
import { TRADE_GROUP, TradeLayer } from './trade-layer.js';

function fakeChart() {
  const created: OverlayCreate[] = [];
  const removed: unknown[] = [];
  const scrolled: number[] = [];
  const chart: TradeChart = {
    createOverlay: (value) => created.push(value),
    removeOverlay: (filter) => {
      removed.push(filter);
      return true;
    },
    scrollToTimestamp: (timestamp) => scrolled.push(timestamp),
  };
  return { chart, created, removed, scrolled };
}

const trade = (profit: number): BacktestTradeView => ({
  side: 'long', quantity: 1, entryTime: 1_000, entryPrice: 101, exitTime: 4_600, exitPrice: 102, exitReason: 'reverse', commission: 0, profit, profitPercent: 1,
});

describe('TradeLayer', () => {
  it('marks a trade: a line from entry to exit in the result\'s colour, and a label at each end, then centres on it', () => {
    const { chart, created, scrolled } = fakeChart();
    new TradeLayer(() => chart).show(trade(1));
    expect(created.map((o) => [o.name, o.groupId])).toEqual([['segment', TRADE_GROUP], ['simpleAnnotation', TRADE_GROUP], ['simpleAnnotation', TRADE_GROUP]]);
    expect(created[0]?.points).toEqual([{ timestamp: 1_000_000, value: 101 }, { timestamp: 4_600_000, value: 102 }]);
    expect(created[0]?.styles).toMatchObject({ line: { color: '#16a34a' } });
    expect(created[1]?.extendData).toBe('Long 101');
    expect(created[2]?.extendData).toBe('Exit 102 (+1)');
    expect(scrolled).toEqual([1_000_000]);
  });

  it('colours a loss red', () => {
    const { chart, created } = fakeChart();
    new TradeLayer(() => chart).show(trade(-2));
    expect(created[0]?.styles).toMatchObject({ line: { color: '#dc2626' } });
  });

  it('replaces the previous marks, and clears them with no trade', () => {
    const { chart, created, removed } = fakeChart();
    const layer = new TradeLayer(() => chart);
    layer.show(trade(1));
    layer.show(trade(1));
    expect(removed).toEqual([{ groupId: TRADE_GROUP }, { groupId: TRADE_GROUP }]);
    expect(created).toHaveLength(6);
    layer.show(undefined);
    expect(removed).toHaveLength(3);
    expect(created).toHaveLength(6);
  });

  it('does nothing while there is no chart', () => {
    expect(() => new TradeLayer(() => undefined).show(trade(1))).not.toThrow();
  });
});
