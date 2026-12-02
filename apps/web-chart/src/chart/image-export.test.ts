import { describe, expect, it } from 'vitest';

import { exportCaption, exportFileName } from './image-export.js';

const AT = new Date('2026-12-02T17:30:45Z');

describe('image export names (UI-14)', () => {
  it('names the file by instrument, timeframe and the UTC minute', () => {
    expect(exportFileName('BTCUSD', '1h', AT)).toBe('BTCUSD-1h-2026-12-02-1730.png');
    expect(exportFileName('NVDA', '1D', new Date('2027-01-05T03:04:00Z'))).toBe('NVDA-1D-2027-01-05-0304.png');
  });

  it('keeps only letters, digits and dashes, whatever the instrument is called', () => {
    expect(exportFileName('ETH/BTC', '15m', AT)).toBe('ETH-BTC-15m-2026-12-02-1730.png');
    expect(exportFileName('../x y?', '1m', AT)).toBe('x-y-1m-2026-12-02-1730.png');
    expect(exportFileName('BTCUSD', '1h', AT)).toMatch(/^[A-Za-z0-9-]+\.png$/);
  });

  it('the caption says what the picture shows and when it was made', () => {
    expect(exportCaption('BTCUSD', '1h', AT)).toBe('BTCUSD · 1h · 2026-12-02 17:30 UTC');
  });
});
