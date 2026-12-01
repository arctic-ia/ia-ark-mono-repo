import { describe, expect, it } from 'vitest';

import { dateText, defaultForm, toRequest } from './backtest-form.js';

const NOW = 1_794_312_000; // 2026-11-10 12:00 UTC

describe('defaultForm', () => {
  it('starts on the chart\'s instrument and timeframe, looking back far enough for the timeframe, today included', () => {
    expect(dateText(NOW)).toBe('2026-11-10');
    const hourly = defaultForm('BTCUSD', '1h', 'sma', NOW);
    expect([hourly.symbol, hourly.timeframe, hourly.indicator, hourly.to]).toEqual(['BTCUSD', '1h', 'sma', '2026-11-10']);
    expect(hourly.from).toBe('2026-08-12');
    expect(defaultForm('BTCUSD', '1m', 'sma', NOW).from).toBe('2026-11-07');
  });
});

describe('toRequest', () => {
  const form = defaultForm('BTCUSD', '1h', 'sma', NOW);

  it('makes the request: whole UTC days, both included, with the simulator\'s settings', () => {
    const made = toRequest({ ...form, from: '2026-11-01', to: '2026-11-02', capital: '5000', sizingKind: 'fixed', sizingValue: '2', commission: '0.1', directions: 'long' }, { length: 10 });
    expect(made).toEqual({
      ok: true,
      request: {
        instrument: 'BTCUSD',
        timeframe: '1h',
        from: Date.UTC(2026, 10, 1) / 1000,
        to: Date.UTC(2026, 10, 3) / 1000 - 1,
        indicator: 'sma',
        settings: { length: 10 },
        backtest: { initialCapital: 5000, sizing: { kind: 'fixed', quantity: 2 }, commissionPercent: 0.1, directions: 'long' },
      },
    });
  });

  it('sends no settings when the indicator is not on the chart, so the server uses its defaults', () => {
    const made = toRequest(form);
    expect(made.ok && 'settings' in made.request).toBe(false);
  });

  it('says in words what is wrong, before asking the server', () => {
    const message = (f: Partial<typeof form>) => {
      const made = toRequest({ ...form, ...f });
      return made.ok ? undefined : made.message;
    };
    expect(message({ indicator: '' })).toBe('Choose an indicator.');
    expect(message({ from: '' })).toBe('Choose a start and an end date.');
    expect(message({ from: '2026-11-05', to: '2026-11-01' })).toBe('The start date must be on or before the end date.');
    expect(message({ capital: '0' })).toContain('Starting capital');
    expect(message({ sizingKind: 'percentOfEquity', sizingValue: '150' })).toContain('Percent of equity');
    expect(message({ sizingKind: 'fixed', sizingValue: 'abc' })).toContain('Units per trade');
    expect(message({ commission: '100' })).toContain('Commission');
    expect(message({})).toBeUndefined();
  });
});
