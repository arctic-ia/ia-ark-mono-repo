// Synthetic responses in Databento's shape (one JSON object per line), not recorded Databento data.

import type { Instrument } from '@aia/shared-kernel';
import { describe, expect, it } from 'vitest';

import { DatabentoError, DatabentoOhlcv, parseOhlcvLines } from './databento-ohlcv.js';

const NVDA: Instrument = {
  symbol: 'NVDA', kind: 'stock', venue: 'NASDAQ', timeZone: 'America/New_York',
  priceScale: 2, volumeScale: 0, rawPriceScale: 6, rawVolumeScale: 6,
};
const KEY = 'db-test-key-not-real-0123456789';

const line = (ts: string, p = '162.200000000', v = '294') =>
  JSON.stringify({ hd: { ts_event: ts, rtype: 33, publisher_id: 95, instrument_id: 11667 }, open: p, high: p, low: p, close: p, volume: v });
const body = (...lines: string[]) => `${lines.join('\n')}\n`;
const ok = (text: string, status = 200, headers: Record<string, string> = {}) => new Response(text, { status, headers });
const noSleep = () => Promise.resolve();

describe('parseOhlcvLines', () => {
  it('reads prices and volumes at the raw scale, grouped by UTC day', () => {
    const bars = parseOhlcvLines(NVDA, body(line('2026-11-24T09:00:00.000000000Z'), line('2026-11-25T00:59:00.000000000Z', '174.617297000', '12')), new Set(['2026-11-24', '2026-11-25']));
    expect(bars.get('2026-11-24')?.[0]).toMatchObject({ open: 162_200_000, volume: 294_000_000 });
    expect(bars.get('2026-11-25')?.[0]).toMatchObject({ open: 174_617_297, volume: 12_000_000 });
  });

  it('keeps only the requested days', () => {
    const bars = parseOhlcvLines(NVDA, body(line('2026-11-23T20:00:00.000000000Z'), line('2026-11-24T09:00:00.000000000Z')), new Set(['2026-11-24']));
    expect([...bars.keys()]).toEqual(['2026-11-24']);
  });

  it('refuses what raw should not hold: a digit beyond the scale, a partial minute, bad JSON', () => {
    expect(() => parseOhlcvLines(NVDA, body(line('2026-11-24T09:00:00.000000000Z', '162.200000500')), new Set(['2026-11-24']))).toThrow(DatabentoError);
    expect(() => parseOhlcvLines(NVDA, body(line('2026-11-24T09:00:30.000000000Z')), new Set(['2026-11-24']))).toThrow(/whole minute/);
    expect(() => parseOhlcvLines(NVDA, 'not json\n', new Set(['2026-11-24']))).toThrow(/Not JSON/);
  });
});

describe('DatabentoOhlcv', () => {
  it('asks for the requested days with the key in Basic auth, never in the URL', async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const fetch = (url: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: String(url), auth: new Headers(init?.headers).get('authorization') });
      return Promise.resolve(ok(body(line('2026-11-24T09:00:00.000000000Z'))));
    };
    const result = await new DatabentoOhlcv({ apiKey: KEY, fetch, sleep: noSleep }).fetchDays(NVDA, ['2026-11-25', '2026-11-24']);
    expect(result.get('2026-11-24')).toHaveLength(1);
    expect(result.get('2026-11-25')).toEqual([]);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toContain('schema=ohlcv-1m');
    expect(seen[0]?.url).toContain('start=2026-11-24T00%3A00%3A00.000Z');
    expect(seen[0]?.url).not.toContain(KEY);
    expect(seen[0]?.auth).toBe(`Basic ${Buffer.from(`${KEY}:`).toString('base64')}`);
  });

  it('retries a 429, then gives up with the reason and never the key', async () => {
    let calls = 0;
    const flaky = () => Promise.resolve(++calls === 1 ? ok('{"detail":"slow down"}', 429, { 'retry-after': '1' }) : ok(body(line('2026-11-24T09:00:00.000000000Z'))));
    expect((await new DatabentoOhlcv({ apiKey: KEY, fetch: flaky, sleep: noSleep }).fetchDay(NVDA, '2026-11-24'))).toHaveLength(1);
    const refused = () => Promise.resolve(ok('{"detail":"forbidden"}', 403));
    const error = await new DatabentoOhlcv({ apiKey: KEY, fetch: refused, sleep: noSleep }).fetchDay(NVDA, '2026-11-24').catch((e: Error) => e);
    expect(error).toBeInstanceOf(DatabentoError);
    expect((error as Error).message).toContain('403');
    expect((error as Error).message).not.toContain(KEY);
  });

  it('needs a key', () => {
    expect(() => new DatabentoOhlcv({ apiKey: '' })).toThrow(DatabentoError);
  });
});
