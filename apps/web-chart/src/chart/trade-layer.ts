// One backtest trade marked on the chart (UI-06): a line from its entry to its
// exit (green for a win, red for a loss) with a label at each end. Overlays in
// one group, pinned to bar times and prices; showing another trade, or none,
// replaces them. Kept apart from the trader's own drawings (DRAWING_GROUP).

import type { BacktestTradeView } from '@aia/client-contract';
import type { OverlayCreate, OverlayFilter } from 'klinecharts';

export const TRADE_GROUP = 'aia-trade';

/** The part of KLineChart's Chart used here (a fake in the unit tests). */
export interface TradeChart {
  createOverlay(value: OverlayCreate): unknown;
  removeOverlay(filter?: OverlayFilter): boolean;
  scrollToTimestamp(timestamp: number, animationDuration?: number): void;
}

export class TradeLayer {
  constructor(private readonly chart: () => TradeChart | undefined) {}

  /** Marks `trade`, or clears the chart of trade marks when it is undefined. */
  show(trade: BacktestTradeView | undefined): void {
    const chart = this.chart();
    if (chart === undefined) return;
    chart.removeOverlay({ groupId: TRADE_GROUP });
    if (trade === undefined) return;
    const color = trade.profit >= 0 ? '#16a34a' : '#dc2626';
    const entry = { timestamp: trade.entryTime * 1000, value: trade.entryPrice };
    const exit = { timestamp: trade.exitTime * 1000, value: trade.exitPrice };
    const common = { groupId: TRADE_GROUP, lock: true } as const;
    chart.createOverlay({ ...common, name: 'segment', points: [entry, exit], styles: { line: { color, size: 2 } } });
    chart.createOverlay({ ...common, name: 'simpleAnnotation', points: [entry], extendData: `${trade.side === 'long' ? 'Long' : 'Short'} ${trade.entryPrice}` });
    chart.createOverlay({ ...common, name: 'simpleAnnotation', points: [exit], extendData: `Exit ${trade.exitPrice} (${trade.profit >= 0 ? '+' : ''}${trade.profit})` });
    chart.scrollToTimestamp(entry.timestamp);
  }
}
