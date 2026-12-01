import { describe, expect, it } from 'vitest';

import { refreshCommand, stockSymbols } from './stock-refresh.js';

const PLAN = JSON.stringify({
  instruments: [
    { symbol: 'BTCUSD', history: [{ provider: 'coinbase' }] },
    { symbol: 'NVDA', history: [{ provider: 'massive', from: '2024-11-11' }] },
    { symbol: 'AMD', history: [{ provider: 'massive' }] },
  ],
});

describe('stock refresh', () => {
  it('takes every instrument whose history comes from Massive, in plan order, and no crypto', () => {
    expect(stockSymbols(PLAN)).toEqual(['NVDA', 'AMD']);
  });

  it('refuses a symbol that could change the command', () => {
    expect(() => stockSymbols(JSON.stringify({ instruments: [{ symbol: 'X; rm', history: [{ provider: 'massive' }] }] }))).toThrow(/not an instrument symbol/);
  });

  it('runs backfill for each of them', () => {
    expect(refreshCommand(['NVDA', 'AMD'])).toEqual(['tsx', 'apps/hydration/src/backfill.ts', '--symbol', 'NVDA', '--symbol', 'AMD']);
  });

  it('reads the real feed plan: all 13 stocks', () => {
    expect(stockSymbols()).toHaveLength(13);
  });
});
