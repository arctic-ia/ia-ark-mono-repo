// From raw minutes to the minutes bars are built from (M1-08b). Pure.
//
// Raw keeps what Massive sent: stock prices to 6 places, volumes to 6 places
// (fractional shares), extended hours included (rule 3, M1-07). Cooked bars
// are shown to the instrument's own precision (2 places, whole shares) and
// hold regular hours only (docs/bar-rules.md, Stocks). This is the one place
// raw becomes that: every consumer of 1-minute bars reads through it, so cooking,
// the cooked reader's tail, the rebuild check and the 1m the API serves agree.
//
// - Prices are rounded half up to the price scale. A bar's prices are copied
//   from its minutes (open, high, low, close), and rounding never reorders
//   values, so rounding each minute and then rolling up equals rolling up and
//   then rounding.
// - Volume is rounded half up to whole shares per minute, then summed in
//   whole units (exact integer arithmetic, no float drift). A minute's
//   fractional share can move a bar's volume by at most half a share a minute.
// - A minute outside the session (pre-market, after-hours, weekends,
//   holidays, past an early close) belongs to no bar and is dropped.
// Instruments with no raw scale of their own (crypto) pass through untouched.

import type { Bar, Instrument, MarketCalendar } from '@aia/shared-kernel';
import { alignToTimeframe, hasSessions, price, rawPriceScale, rawVolumeScale, volume } from '@aia/shared-kernel';

/** `value` (a whole scaled number) at `from` decimal places, as a whole number at `to` places; half up. */
function rescale(value: number, from: number, to: number): number {
  if (from === to) return value;
  if (from < to) return value * 10 ** (to - from);
  const factor = 10 ** (from - to);
  return Math.floor((value + factor / 2) / factor);
}

export function toDisplayMinutes(instrument: Instrument, minutes: readonly Bar[], calendar: MarketCalendar | undefined): Bar[] {
  const sessions = hasSessions(instrument);
  const priceFrom = rawPriceScale(instrument);
  const volumeFrom = rawVolumeScale(instrument);
  const same = priceFrom === instrument.priceScale && volumeFrom === instrument.volumeScale;
  if (!sessions && same) return [...minutes];
  const kept = sessions ? minutes.filter((m) => alignToTimeframe(instrument, '1m', m.time, calendar) !== undefined) : minutes;
  if (same) return [...kept];
  const p = (v: number) => price(rescale(v, priceFrom, instrument.priceScale));
  return kept.map((m) => ({
    time: m.time,
    open: p(m.open),
    high: p(m.high),
    low: p(m.low),
    close: p(m.close),
    volume: volume(rescale(m.volume, volumeFrom, instrument.volumeScale)),
  }));
}
