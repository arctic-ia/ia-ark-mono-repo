// The backtest panel's form (UI-06): its starting values, and the request it
// makes. Pure; the server checks everything again (plan, bounds, settings).

import type { BacktestDirections, BacktestRequest, IndicatorSettings } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';

export interface BacktestForm {
  readonly symbol: string;
  readonly timeframe: Timeframe;
  /** UTC dates, YYYY-MM-DD, both days included. */
  readonly from: string;
  readonly to: string;
  readonly indicator: string;
  readonly capital: string;
  readonly sizingKind: 'fixed' | 'percentOfEquity';
  readonly sizingValue: string;
  readonly commission: string;
  readonly directions: BacktestDirections;
}

const DAY = 86_400;

/** How far back a first run looks: enough bars to be worth reading, well under the server's bound. */
const DEFAULT_DAYS: Readonly<Record<Timeframe, number>> = { '1m': 3, '5m': 14, '15m': 30, '1h': 90, '4h': 365, '1D': 365 * 3, '1W': 365 * 8, '1M': 365 * 15 };

export const dateText = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);

export function defaultForm(symbol: string, timeframe: Timeframe, indicator: string, now: number): BacktestForm {
  return {
    symbol,
    timeframe,
    from: dateText(now - DEFAULT_DAYS[timeframe] * DAY),
    to: dateText(now),
    indicator,
    capital: '10000',
    sizingKind: 'percentOfEquity',
    sizingValue: '100',
    commission: '0',
    directions: 'both',
  };
}

type Made = { readonly ok: true; readonly request: BacktestRequest } | { readonly ok: false; readonly message: string };

const parseDay = (text: string): number | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const ms = Date.parse(`${text}T00:00:00Z`);
  return Number.isNaN(ms) ? undefined : ms / 1000;
};

const parseNumber = (text: string): number | undefined => {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
};

/** The request for the form, or what is wrong with it in words. `settings` are the indicator's accepted settings, if it is on the chart. */
export function toRequest(form: BacktestForm, settings?: IndicatorSettings): Made {
  if (form.indicator === '') return { ok: false, message: 'Choose an indicator.' };
  const from = parseDay(form.from);
  const to = parseDay(form.to);
  if (from === undefined || to === undefined) return { ok: false, message: 'Choose a start and an end date.' };
  if (from > to) return { ok: false, message: 'The start date must be on or before the end date.' };
  const capital = parseNumber(form.capital);
  if (capital === undefined || capital <= 0) return { ok: false, message: 'Starting capital must be a number above 0.' };
  const size = parseNumber(form.sizingValue);
  if (form.sizingKind === 'fixed' && (size === undefined || size <= 0)) return { ok: false, message: 'Units per trade must be a number above 0.' };
  if (form.sizingKind === 'percentOfEquity' && (size === undefined || size <= 0 || size > 100)) return { ok: false, message: 'Percent of equity must be above 0 and at most 100.' };
  const commission = parseNumber(form.commission);
  if (commission === undefined || commission < 0 || commission >= 100) return { ok: false, message: 'Commission must be from 0 to below 100 percent.' };
  return {
    ok: true,
    request: {
      instrument: form.symbol,
      timeframe: form.timeframe,
      from,
      // The whole end day.
      to: to + DAY - 1,
      indicator: form.indicator,
      ...(settings === undefined ? {} : { settings }),
      backtest: {
        initialCapital: capital,
        sizing: form.sizingKind === 'fixed' ? { kind: 'fixed', quantity: size as number } : { kind: 'percentOfEquity', percent: size as number },
        commissionPercent: commission,
        directions: form.directions,
      },
    },
  };
}
