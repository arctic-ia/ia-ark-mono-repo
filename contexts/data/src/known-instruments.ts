import type { Instrument } from '@aia/shared-kernel';
import { ALL_INSTRUMENTS } from '@aia/market-data';

/** Every instrument the platform serves: the parity set (BTC, ETH, NVDA, TSLA) and the other listed stocks. */
export const KNOWN_INSTRUMENTS: readonly Instrument[] = ALL_INSTRUMENTS;
