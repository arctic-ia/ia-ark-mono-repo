import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { KNOWN_INSTRUMENTS } from './known-instruments.js';

describe('KNOWN_INSTRUMENTS', () => {
  it('has each symbol once and matches the feed plan, so no instrument is served without a source', () => {
    const symbols = KNOWN_INSTRUMENTS.map((i) => i.symbol);
    expect(new Set(symbols).size).toBe(symbols.length);
    const plan = JSON.parse(readFileSync(new URL('../../../config/feeds.json', import.meta.url), 'utf8')) as { instruments: { symbol: string }[] };
    expect(plan.instruments.map((i) => i.symbol).sort()).toEqual([...symbols].sort());
  });
});
