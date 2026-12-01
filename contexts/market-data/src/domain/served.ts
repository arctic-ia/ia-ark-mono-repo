// Which instrument and timeframe pairs have bars to serve (M2-03). Pure.
//
// Every instrument, every timeframe: crypto (1D, 1W and 1M since M1-08a) and
// stocks (since M1-08b, once raw minutes are read at the instrument's display
// precision and regular hours, domain/display-minutes.ts). Kept as the one
// place that can refuse a pair, with the reason a client can show.

import type { Instrument, Timeframe } from '@aia/shared-kernel';

/** `undefined` when served, otherwise why not, in words a client can show. */
export function whyNotServed(instrument: Instrument, timeframe: Timeframe): string | undefined {
  void [instrument, timeframe];
  return undefined;
}
