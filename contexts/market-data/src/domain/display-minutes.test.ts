// Hand-worked: each expected number comes from the minutes in the test.

import type { Bar, Instrument } from '@aia/shared-kernel';
import { barTimeFromUtcParts, nyseCalendar, price, volume } from '@aia/shared-kernel';
import { describe, expect, it } from 'vitest';

import { rollUp } from './roll-up.js';
import { toDisplayMinutes } from './display-minutes.js';

const NVDA: Instrument = {
  symbol: 'NVDA', kind: 'stock', venue: 'NASDAQ', timeZone: 'America/New_York',
  priceScale: 2, volumeScale: 0, rawPriceScale: 6, rawVolumeScale: 6,
};
const BTC: Instrument = { symbol: 'BTCUSD', kind: 'crypto', venue: 'COINBASE', timeZone: 'UTC', priceScale: 2, volumeScale: 8 };
const calendar = nyseCalendar();

/** A raw minute at the given UTC time, prices and volume in raw units (6 places). */
const raw = (h: number, m: number, p: number, v: number, day = 5): Bar => {
  const cents = price(Math.round(p * 1e6));
  return { time: barTimeFromUtcParts(2026, 11, day, h, m), open: cents, high: cents, low: cents, close: cents, volume: volume(Math.round(v * 1e6)) };
};

describe('toDisplayMinutes', () => {
  it('rounds prices half up to the cent and volume half up to a whole share', () => {
    // 2026-11-05 is EST: the session is 14:30 to 21:00 UTC.
    const out = toDisplayMinutes(NVDA, [
      raw(14, 30, 174.617297, 149703.790541), // 174.62, 149,704
      raw(14, 31, 174.615, 0.5), //              174.615 is a tie: up to 174.62; half a share: up to 1
      raw(14, 32, 174.614999, 0.499999), //      174.61; 0
    ], calendar);
    expect(out.map((b) => [b.open, b.volume])).toEqual([
      [17_462, 149_704],
      [17_462, 1],
      [17_461, 0],
    ]);
  });

  it('keeps regular hours only: pre-market, after-hours and a weekend minute are dropped', () => {
    const out = toDisplayMinutes(NVDA, [
      raw(9, 0, 170, 1),           // 04:00 New York, pre-market
      raw(14, 29, 170, 1),         // 09:29: one minute before the open
      raw(14, 30, 171, 1),         // 09:30: the open
      raw(20, 59, 172, 1),         // 15:59: the last minute
      raw(21, 0, 173, 1),          // 16:00: after the close
      raw(15, 0, 174, 1, 7),       // Saturday
    ], calendar);
    expect(out.map((b) => b.close)).toEqual([17_100, 17_200]);
  });

  it('cuts an early close at 13:00 New York (the day after Thanksgiving, 2024-11-29)', () => {
    const at = (h: number, m: number): Bar => ({ ...raw(h, m, 100, 1), time: barTimeFromUtcParts(2024, 11, 29, h, m) });
    // 12:59 New York is 17:59 UTC and the last minute; 13:00 is 18:00 UTC and after the close.
    expect(toDisplayMinutes(NVDA, [at(17, 59), at(18, 0)], calendar)).toHaveLength(1);
  });

  it('sums volume in whole shares: a bar equals the sum of its rounded minutes', () => {
    const minutes = toDisplayMinutes(NVDA, [raw(14, 30, 100, 10.6), raw(14, 31, 100, 10.6), raw(14, 32, 100, 10.6)], calendar);
    expect(rollUp(NVDA, '5m', minutes, calendar)[0]?.volume).toBe(33); // 11 + 11 + 11
  });

  it('leaves an instrument with no raw scale of its own and no sessions untouched', () => {
    const minutes: Bar[] = [{ time: barTimeFromUtcParts(2026, 11, 5, 3, 0), open: price(100), high: price(100), low: price(100), close: price(100), volume: volume(5) }];
    expect(toDisplayMinutes(BTC, minutes, undefined)).toEqual(minutes);
  });
});
