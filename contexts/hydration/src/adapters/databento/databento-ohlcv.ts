// 1-minute stock history from Databento's historical API: the secondary history
// source for stocks (decided by Sham, 2026-11-29; Massive stays primary).
//
// The API:
//   GET https://hist.databento.com/v0/timeseries.get_range
//     ?dataset=EQUS.MINI&symbols=NVDA&schema=ohlcv-1m&start=..&end=..
//      &encoding=json&pretty_px=true&pretty_ts=true&stype_in=raw_symbol
//   - HTTP Basic: the API key is the user name, the password is empty
//   - the body is one JSON object per line (not an array): { hd: { ts_event },
//     open, high, low, close, volume }, prices as decimal strings with 9 places,
//     volume as a whole-number string, ts_event as an ISO time in UTC
//   - a minute with no trades has no record, as everywhere (docs/bar-rules.md)
//   - pre-market and after-hours are included; the session filter is cooking's
//
// CAUTION, measured 2026-11-29: the default dataset `EQUS.MINI` is Databento's
// multi-venue US equities set, NOT the full consolidated tape. For NVDA on
// 2026-11-24 it shows 16.9M shares against 356.0M from Massive (about 5%), and
// prices can differ where the other venues printed. Switching a stock to it
// changes its volume. Never mix the two inside one instrument's history without
// a feed plan entry that dates the change (raw keeps the provider in its key).

import type { Bar, Instrument } from '@aia/shared-kernel';
import { assertCoherent, barTime, parseScaled, price, rawPriceScale, rawVolumeScale, volume, zonedDateKey } from '@aia/shared-kernel';

import type { HistoryProviderPort } from '../../application/history-provider-port.js';
import { dayEnd, dayStart } from '../../domain/raw-day.js';

export class DatabentoError extends Error {}

export const DATABENTO_BASE_URL = 'https://hist.databento.com';
export const DATABENTO_DEFAULT_DATASET = 'EQUS.MINI';

/** A stock UTC day is at most 960 minutes, so 40 days is about 38,000 lines: one response. */
export const DATABENTO_DAYS_PER_REQUEST = 40;

/** "162.200000000" at scale 6 → 162200000; refuses a non-zero digit beyond the scale (raw is write-once). */
function scaledDecimal(text: unknown, scale: number, what: string): number {
  const m = typeof text === 'string' ? /^(\d+)(?:\.(\d+))?$/.exec(text) : null;
  if (m === null) throw new DatabentoError(`${what} is not a decimal string: ${JSON.stringify(text)}`);
  const fraction = m[2] ?? '';
  if (/[1-9]/.test(fraction.slice(scale))) throw new DatabentoError(`${what} ${text as string} needs more than ${scale} decimal places`);
  return parseScaled(`${m[1] as string}${scale > 0 ? `.${fraction.slice(0, scale).padEnd(scale, '0')}` : ''}`, scale);
}

/** Parse the response body (one JSON object per line) into bars grouped by UTC day, keeping the requested dates. */
export function parseOhlcvLines(instrument: Instrument, body: string, dates: ReadonlySet<string>): Map<string, Bar[]> {
  const priceScale = rawPriceScale(instrument);
  const volumeScale = rawVolumeScale(instrument);
  const bars = new Map<string, Bar[]>();
  for (const line of body.split('\n')) {
    if (line.trim() === '') continue;
    let row: { hd?: { ts_event?: unknown }; open?: unknown; high?: unknown; low?: unknown; close?: unknown; volume?: unknown };
    try {
      row = JSON.parse(line) as typeof row;
    } catch {
      throw new DatabentoError(`Not JSON: ${line.slice(0, 120)}`);
    }
    const ts = row.hd?.ts_event;
    const ms = typeof ts === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(\.0+)?Z$/.test(ts) ? Date.parse(ts) : Number.NaN;
    if (!Number.isFinite(ms)) throw new DatabentoError(`ts_event is not a whole minute in UTC: ${JSON.stringify(ts)}`);
    const time = barTime(ms / 1000);
    const date = zonedDateKey(time, 'UTC');
    if (!dates.has(date)) continue;
    const what = `${instrument.symbol} ${ts as string}`;
    const bar: Bar = {
      time,
      open: price(scaledDecimal(row.open, priceScale, `${what} open`)),
      high: price(scaledDecimal(row.high, priceScale, `${what} high`)),
      low: price(scaledDecimal(row.low, priceScale, `${what} low`)),
      close: price(scaledDecimal(row.close, priceScale, `${what} close`)),
      volume: volume(scaledDecimal(row.volume, volumeScale, `${what} volume`)),
    };
    assertCoherent(bar);
    const day = bars.get(date);
    if (day === undefined) bars.set(date, [bar]);
    else day.push(bar);
  }
  return bars;
}

export interface DatabentoOptions {
  /** The API key. Sent only in the Authorization header, never in a URL or error. */
  readonly apiKey: string;
  readonly dataset?: string;
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly maxAttempts?: number;
}

export class DatabentoOhlcv implements HistoryProviderPort {
  readonly name = 'databento';
  readonly daysPerRequest = DATABENTO_DAYS_PER_REQUEST;
  private readonly baseUrl: string;
  private readonly dataset: string;
  private readonly fetcher: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly maxAttempts: number;
  private readonly headers: Record<string, string>;

  constructor(options: DatabentoOptions) {
    if (options.apiKey === '') throw new DatabentoError('No Databento API key');
    this.baseUrl = options.baseUrl ?? DATABENTO_BASE_URL;
    this.dataset = options.dataset ?? DATABENTO_DEFAULT_DATASET;
    this.fetcher = options.fetch ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.maxAttempts = options.maxAttempts ?? 5;
    this.headers = { Authorization: `Basic ${Buffer.from(`${options.apiKey}:`).toString('base64')}` };
  }

  async fetchDay(instrument: Instrument, date: string): Promise<Bar[]> {
    return (await this.fetchDays(instrument, [date])).get(date) ?? [];
  }

  async fetchDays(instrument: Instrument, dates: readonly string[]): Promise<Map<string, Bar[]>> {
    const sorted = [...dates].sort();
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const result = new Map<string, Bar[]>(sorted.map((date) => [date, []]));
    if (first === undefined || last === undefined) return result;

    const query = new URLSearchParams({
      dataset: this.dataset,
      symbols: instrument.symbol,
      schema: 'ohlcv-1m',
      start: new Date(dayStart(first) * 1000).toISOString(),
      end: new Date(dayEnd(last) * 1000).toISOString(),
      encoding: 'json',
      pretty_px: 'true',
      pretty_ts: 'true',
      stype_in: 'raw_symbol',
    });
    const body = await this.get(`${this.baseUrl}/v0/timeseries.get_range?${query.toString()}`, `Databento ${instrument.symbol} ${first}..${last}`);
    for (const [date, bars] of parseOhlcvLines(instrument, body, new Set(sorted))) {
      bars.sort((a, b) => a.time - b.time);
      for (let i = 1; i < bars.length; i++) {
        if (bars[i]?.time === bars[i - 1]?.time) throw new DatabentoError(`Duplicate record at ${bars[i]?.time} on ${date}`);
      }
      result.set(date, bars);
    }
    return result;
  }

  private async get(url: string, label: string): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      const response = await this.fetcher(url, { headers: this.headers });
      if (response.ok) return response.text();
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= this.maxAttempts) {
        // The body says why ({"detail": ...}); the key is never in it, and never in the URL.
        throw new DatabentoError(`${label}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
      }
      const retryAfter = Number(response.headers.get('retry-after'));
      await this.sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(2_000 * 2 ** (attempt - 1), 30_000));
    }
  }
}
