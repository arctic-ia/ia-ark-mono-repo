// Every instrument the platform serves: the parity set (BTC, ETH, NVDA, TSLA, with
// TradingView fixtures), the other listed crypto and the other listed stocks. Commands that take --symbol
// look here; parity looks only at PARITY_INSTRUMENTS, which has the fixtures.

import type { Instrument } from '@aia/shared-kernel';

import { LISTED_CRYPTO } from './listed-crypto.js';
import { LISTED_STOCKS } from './listed-stocks.js';
import { PARITY_INSTRUMENTS } from './parity-instruments.js';

export const ALL_INSTRUMENTS: readonly Instrument[] = [...PARITY_INSTRUMENTS, ...LISTED_CRYPTO, ...LISTED_STOCKS];

export function instrumentBySymbol(symbol: string): Instrument | undefined {
  return ALL_INSTRUMENTS.find((i) => i.symbol === symbol.toUpperCase());
}
