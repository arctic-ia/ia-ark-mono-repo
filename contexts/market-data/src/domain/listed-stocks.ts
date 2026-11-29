// US stocks served from Massive history beyond the two parity stocks (NVDA, TSLA).
// They have no TradingView fixtures, so they are not in PARITY_INSTRUMENTS: parity
// loops over that list and would demand files for each. Same precision rules as
// NVDA and TSLA (parity-instruments.ts): prices shown to 2 places, whole shares,
// raw keeps what Massive sends (6 places). Coverage checked against Massive on
// 2026-11-29: every symbol below returned active 1-minute bars.

import type { Instrument } from '@aia/shared-kernel';

function usStock(symbol: string, venue: 'NASDAQ' | 'NYSE'): Instrument {
  return {
    symbol,
    kind: 'stock',
    venue,
    timeZone: 'America/New_York',
    priceScale: 2,
    volumeScale: 0,
    rawPriceScale: 6,
    rawVolumeScale: 6,
  };
}

export const ALAB = usStock('ALAB', 'NASDAQ');
export const AMD = usStock('AMD', 'NASDAQ');
export const ARM = usStock('ARM', 'NASDAQ');
export const ASML = usStock('ASML', 'NASDAQ');
export const AVGO = usStock('AVGO', 'NASDAQ');
export const GOOG = usStock('GOOG', 'NASDAQ');
export const META = usStock('META', 'NASDAQ');
export const MRVL = usStock('MRVL', 'NASDAQ');
export const MU = usStock('MU', 'NASDAQ');
export const PLTR = usStock('PLTR', 'NASDAQ');
export const TSM = usStock('TSM', 'NYSE');

export const LISTED_STOCKS: readonly Instrument[] = [ALAB, AMD, ARM, ASML, AVGO, GOOG, META, MRVL, MU, PLTR, TSM];
