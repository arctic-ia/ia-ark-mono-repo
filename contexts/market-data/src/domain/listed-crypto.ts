// Crypto served from Coinbase beyond the two parity instruments (BTCUSD, ETHUSD).
// No TradingView fixtures, so not in PARITY_INSTRUMENTS (parity loops over that
// list and would demand files). Precision is Coinbase's own for the product,
// read from its public product list on 2026-12-02: prices in cents
// (quote_increment 0.01), sizes to 8 places (base_increment 0.00000001), the
// same as BTC and ETH. Raw is stored as received, so these are also its scales.

import type { Instrument } from '@aia/shared-kernel';

/** SOL, for the ratio charts (UI-16, UI-17): SOL/BTC and others. */
export const SOLUSD: Instrument = {
  symbol: 'SOLUSD',
  kind: 'crypto',
  venue: 'COINBASE',
  timeZone: 'UTC',
  priceScale: 2,
  volumeScale: 8,
};

export const LISTED_CRYPTO: readonly Instrument[] = [SOLUSD];
