// A 1-minute source that gives bars as they are built from (M1-08b): raw
// minutes converted to the instrument's display precision and cut to its
// session (domain/display-minutes.ts). Wraps the raw-backed source the apps
// hand over; instruments it does not know pass through unchanged.

import type { Bar, BarTime, Instrument, MarketCalendar } from '@aia/shared-kernel';

import { toDisplayMinutes } from '../domain/display-minutes.js';
import type { OneMinuteBarSourcePort } from './one-minute-bar-source-port.js';

export class DisplayMinuteSource implements OneMinuteBarSourcePort {
  private readonly bySymbol: ReadonlyMap<string, Instrument>;

  constructor(
    private readonly source: OneMinuteBarSourcePort,
    instruments: readonly Instrument[],
    /** Required for instruments with sessions. */
    private readonly calendar?: MarketCalendar,
  ) {
    this.bySymbol = new Map(instruments.map((i) => [i.symbol, i]));
  }

  async read(symbol: string, from: BarTime, until: BarTime): Promise<Bar[]> {
    const minutes = await this.source.read(symbol, from, until);
    const instrument = this.bySymbol.get(symbol);
    return instrument === undefined ? minutes : toDisplayMinutes(instrument, minutes, this.calendar);
  }
}
