// A backtest run as clients see it (UI-06). Pure.
//
//   POST /backtests   body { instrument, timeframe, from, to, indicator, settings?, backtest? }
//
// The shared backtest engine over an indicator's drawn entry markers, on the
// bars the caller's plan allows. Only drawn outputs feed it (CLAUDE.md rule 5);
// nothing about the indicator's internals comes back. Prices are the
// instrument's display precision, money to the cent.

import type { IndicatorSettings } from './indicator-settings.js';

/** The most bars one run reads. */
export const BACKTEST_MAX_BARS = 50_000;

export type BacktestSizing =
  | { readonly kind: 'fixed'; readonly quantity: number }
  /** A share of equity (above 0, at most 100) at each signal's close. */
  | { readonly kind: 'percentOfEquity'; readonly percent: number };

export type BacktestDirections = 'both' | 'long' | 'short';

/** What to simulate. Every field is optional; the defaults are TradingView's Strategy Tester (capital 1,000,000, 1 unit, no commission, both sides). */
export interface BacktestSettings {
  readonly initialCapital?: number;
  readonly sizing?: BacktestSizing;
  /** Percent of each fill's value, from 0 to below 100. */
  readonly commissionPercent?: number;
  readonly directions?: BacktestDirections;
}

export interface BacktestRequest {
  readonly instrument: string;
  readonly timeframe: string;
  /** First bar time to include, in UTC seconds. */
  readonly from: number;
  /** Last bar time to include, in UTC seconds; later than now is cut to now. */
  readonly to: number;
  readonly indicator: string;
  /** Missing keys take their default; checked like POST /indicators/:id/settings. */
  readonly settings?: IndicatorSettings;
  readonly backtest?: BacktestSettings;
}

export interface BacktestTradeView {
  readonly side: 'long' | 'short';
  readonly quantity: number;
  readonly entryTime: number;
  readonly entryPrice: number;
  readonly exitTime: number;
  readonly exitPrice: number;
  readonly exitReason: 'signal' | 'reverse' | 'stop' | 'target';
  readonly commission: number;
  /** Net of commission. */
  readonly profit: number;
  readonly profitPercent: number;
}

export interface BacktestOpenView {
  readonly side: 'long' | 'short';
  readonly quantity: number;
  readonly entryTime: number;
  readonly entryPrice: number;
  /** At the last bar's close. */
  readonly openProfit: number;
}

export interface BacktestTotalsView {
  readonly closedTrades: number;
  readonly winningTrades: number;
  readonly losingTrades: number;
  readonly winRate: number;
  readonly grossProfit: number;
  readonly grossLoss: number;
  readonly netProfit: number;
  /** Net profit as a percentage of initial capital. */
  readonly roi: number;
  /** Null with no losing trade. */
  readonly profitFactor: number | null;
  readonly commission: number;
  readonly averageTrade: number;
}

export interface EquityPointView {
  readonly time: number;
  readonly equity: number;
  /** Equity minus its running peak; 0 or below. */
  readonly drawdown: number;
  readonly drawdownPercent: number;
}

export interface BacktestResponse {
  readonly indicatorId: string;
  readonly name: string;
  readonly instrument: string;
  readonly timeframe: string;
  /** The first and last bar the run used, in UTC seconds, and how many bars. */
  readonly from: number;
  readonly to: number;
  readonly bars: number;
  readonly settings: IndicatorSettings;
  /** What was simulated, with the defaults filled in. */
  readonly backtest: {
    readonly initialCapital: number;
    readonly sizing: BacktestSizing;
    readonly commissionPercent: number;
    readonly directions: BacktestDirections;
  };
  readonly trades: readonly BacktestTradeView[];
  readonly open?: BacktestOpenView;
  readonly totals: BacktestTotalsView;
  /** At most 1,000 points, always the first and last bar and each stretch's deepest dip. */
  readonly equity: readonly EquityPointView[];
  readonly finalEquity: number;
  /** The deepest drawdown over every bar, as a positive amount and as a percentage of its peak. */
  readonly maxDrawdown: number;
  readonly maxDrawdownPercent: number;
}
