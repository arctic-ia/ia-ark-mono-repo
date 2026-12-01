// POST /backtests (UI-06): the request body checked, and the answer built,
// free of HTTP. The rules are elsewhere: settings by acceptSettings, the plan
// by ReadQueries, the run by @aia/backtesting. Bounds live here.

import type { BacktestDirections, BacktestResponse, BacktestSizing, IndicatorSettings } from '@aia/client-contract';
import { BACKTEST_MAX_BARS } from '@aia/client-contract';
import type { BacktestConfig, BacktestRun } from '@aia/backtesting';
import { TRADINGVIEW_DEFAULTS } from '@aia/backtesting';
import type { IndicatorDefinition } from '@aia/indicators';
import type { Bar, Instrument, Timeframe } from '@aia/shared-kernel';
import { isTimeframe, timeframeSeconds } from '@aia/shared-kernel';

export interface BacktestInput {
  readonly symbol: string;
  readonly timeframe: Timeframe;
  readonly from: number;
  readonly to: number;
  readonly indicator: string;
  readonly settings: unknown;
  readonly config: BacktestConfig;
  readonly directions: BacktestDirections;
}

type Parsed = { readonly ok: true; readonly input: BacktestInput } | { readonly ok: false; readonly message: string };

const FIELDS = new Set(['instrument', 'timeframe', 'from', 'to', 'indicator', 'settings', 'backtest']);
const BACKTEST_FIELDS = new Set(['initialCapital', 'sizing', 'commissionPercent', 'directions']);
const MAX_AMOUNT = 1e12;

const bad = (message: string): Parsed => ({ ok: false, message });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_AMOUNT;

/** Checks the body's shape and ranges; the instrument, plan, indicator and settings are checked after. */
export function parseBacktestRequest(body: unknown): Parsed {
  if (!isObject(body)) return bad('the body must be an object: { instrument, timeframe, from, to, indicator, settings?, backtest? }');
  for (const name of Object.keys(body)) if (!FIELDS.has(name)) return bad(`unknown field "${name}"; allowed: ${[...FIELDS].join(', ')}`);
  const symbol = body['instrument'];
  if (typeof symbol !== 'string' || symbol === '') return bad('"instrument" is required, for example BTCUSD');
  const timeframe = body['timeframe'];
  if (typeof timeframe !== 'string' || !isTimeframe(timeframe)) return bad('"timeframe" must be one of 1m, 5m, 15m, 1h, 4h, 1D, 1W, 1M');
  const { from, to } = body;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 0) return bad('"from" must be a time in whole UTC seconds');
  if (typeof to !== 'number' || !Number.isInteger(to) || to < 0) return bad('"to" must be a time in whole UTC seconds');
  if (from >= to) return bad('"from" must be earlier than "to"');
  const indicator = body['indicator'];
  if (typeof indicator !== 'string' || indicator === '') return bad('"indicator" is required, for example sma');

  const given = body['backtest'] ?? {};
  if (!isObject(given)) return bad('"backtest" must be an object');
  for (const name of Object.keys(given)) if (!BACKTEST_FIELDS.has(name)) return bad(`unknown backtest field "${name}"; allowed: ${[...BACKTEST_FIELDS].join(', ')}`);
  const initialCapital = given['initialCapital'] ?? TRADINGVIEW_DEFAULTS.initialCapital;
  if (!positive(initialCapital)) return bad('"initialCapital" must be a number above 0');
  const commissionPercent = given['commissionPercent'] ?? 0;
  if (typeof commissionPercent !== 'number' || !Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent >= 100) {
    return bad('"commissionPercent" must be from 0 to below 100');
  }
  const directions = given['directions'] ?? 'both';
  if (directions !== 'both' && directions !== 'long' && directions !== 'short') return bad('"directions" must be both, long or short');
  const sizingGiven = given['sizing'] ?? TRADINGVIEW_DEFAULTS.sizing;
  if (!isObject(sizingGiven)) return bad('"sizing" must be { kind: "fixed", quantity } or { kind: "percentOfEquity", percent }');
  let sizing: BacktestSizing;
  if (sizingGiven['kind'] === 'fixed') {
    if (!positive(sizingGiven['quantity'])) return bad('sizing "quantity" must be a number above 0');
    sizing = { kind: 'fixed', quantity: sizingGiven['quantity'] };
  } else if (sizingGiven['kind'] === 'percentOfEquity') {
    const percent = sizingGiven['percent'];
    if (typeof percent !== 'number' || !(percent > 0 && percent <= 100)) return bad('sizing "percent" must be above 0 and at most 100');
    sizing = { kind: 'percentOfEquity', percent };
  } else return bad('"sizing.kind" must be fixed or percentOfEquity');

  return { ok: true, input: { symbol, timeframe, from, to, indicator, settings: body['settings'] ?? {}, config: { initialCapital, sizing, commissionPercent }, directions } };
}

/** Bars a range would hold at most, so a request that is far too large is refused before any bar is read. */
export function estimatedBars(timeframe: Timeframe, from: number, to: number): number {
  const seconds = timeframeSeconds(timeframe) ?? (timeframe === '1D' ? 86_400 : timeframe === '1W' ? 7 * 86_400 : 28 * 86_400);
  return Math.ceil((to - from) / seconds) + 1;
}

export const rangeTooLarge = (bars: number): string =>
  `that range holds about ${bars.toLocaleString('en-US')} bars; a run reads at most ${BACKTEST_MAX_BARS.toLocaleString('en-US')}. Choose a shorter range or a longer timeframe.`;

export function backtestResponse(
  definition: IndicatorDefinition<unknown>,
  instrument: Instrument,
  input: BacktestInput,
  settings: IndicatorSettings,
  bars: readonly Bar[],
  run: BacktestRun,
): BacktestResponse {
  const { result } = run;
  const { open } = result;
  return {
    indicatorId: definition.id,
    name: definition.name,
    instrument: instrument.symbol,
    timeframe: input.timeframe,
    from: bars[0]?.time ?? input.from,
    to: bars.at(-1)?.time ?? input.to,
    bars: bars.length,
    settings,
    backtest: {
      initialCapital: input.config.initialCapital,
      sizing: input.config.sizing,
      commissionPercent: input.config.commissionPercent ?? 0,
      directions: input.directions,
    },
    trades: result.trades.map(({ side, quantity, entryTime, entryPrice, exitTime, exitPrice, exitReason, commission, profit, profitPercent }) => ({
      side, quantity, entryTime, entryPrice, exitTime, exitPrice, exitReason, commission, profit, profitPercent,
    })),
    ...(open === undefined ? {} : { open: { side: open.side, quantity: open.quantity, entryTime: open.entryTime, entryPrice: open.entryPrice, openProfit: open.openProfit } }),
    totals: result.totals,
    equity: run.equity,
    finalEquity: run.finalEquity,
    maxDrawdown: run.maxDrawdown,
    maxDrawdownPercent: run.maxDrawdownPercent,
  };
}
