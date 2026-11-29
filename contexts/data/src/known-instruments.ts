import type { Instrument } from '@aia/shared-kernel';
import { LISTED_STOCKS, PARITY_INSTRUMENTS } from '@aia/market-data';

/** Every instrument the platform serves: the parity set (BTC, ETH, NVDA, TSLA) and the other listed stocks. */
export const KNOWN_INSTRUMENTS: readonly Instrument[] = [...PARITY_INSTRUMENTS, ...LISTED_STOCKS];
