import { describe, expect, it } from 'vitest';

import { parsePreferences } from './chart-preferences.js';

describe('parsePreferences', () => {
  it('accepts every field, some or none', () => {
    expect(parsePreferences({ instrument: 'ETHUSD', timeframe: '1h', theme: 'dark' })).toEqual({ ok: true, value: { instrument: 'ETHUSD', timeframe: '1h', theme: 'dark' } });
    expect(parsePreferences({ timeframe: '1D' })).toEqual({ ok: true, value: { timeframe: '1D' } });
    expect(parsePreferences({})).toEqual({ ok: true, value: {} });
  });

  it('refuses anything but an object', () => {
    for (const input of [null, 'ETHUSD', 3, [], undefined]) expect(parsePreferences(input).ok).toBe(false);
  });

  it('refuses unknown fields, so nothing else is ever stored', () => {
    expect(parsePreferences({ instrument: 'BTCUSD', password: 'x' })).toEqual({ ok: false, message: 'unknown field "password"' });
  });

  it('refuses malformed values', () => {
    expect(parsePreferences({ instrument: '' }).ok).toBe(false);
    expect(parsePreferences({ instrument: 'X'.repeat(33) }).ok).toBe(false);
    expect(parsePreferences({ instrument: 'BTC USD' }).ok).toBe(false);
    expect(parsePreferences({ instrument: 7 }).ok).toBe(false);
    expect(parsePreferences({ timeframe: '2h' }).ok).toBe(false);
    expect(parsePreferences({ timeframe: '1d' }).ok).toBe(false);
    expect(parsePreferences({ theme: 'blue' }).ok).toBe(false);
  });

  describe('layout (UI-21)', () => {
    const pane = (instrument: string, timeframe: string) => ({ instrument, timeframe });
    const four = { kind: 'four', panes: [pane('BTCUSD', '1h'), pane('ETHUSD', '5m'), pane('NVDA', '1D'), pane('TSLA', '1W')], active: 2, linkInstrument: false, linkCrosshair: true };

    it('accepts a layout with exactly its panes, beside the plain fields', () => {
      expect(parsePreferences({ instrument: 'NVDA', timeframe: '1D', layout: four })).toEqual({ ok: true, value: { layout: four, instrument: 'NVDA', timeframe: '1D' } });
      const single = { kind: 'single', panes: [pane('BTCUSD', '1m')], active: 0, linkInstrument: false, linkCrosshair: false };
      expect(parsePreferences({ layout: single }).ok).toBe(true);
    });

    it('refuses a wrong number of panes, a bad active index, unknown fields and malformed panes', () => {
      const bad = (layout: unknown) => parsePreferences({ layout }).ok;
      expect(bad({ ...four, panes: four.panes.slice(0, 3) })).toBe(false);
      expect(bad({ ...four, kind: 'two-wide' })).toBe(false);
      expect(bad({ ...four, kind: 'six' })).toBe(false);
      expect(bad({ ...four, active: 4 })).toBe(false);
      expect(bad({ ...four, active: -1 })).toBe(false);
      expect(bad({ ...four, active: 1.5 })).toBe(false);
      expect(bad({ ...four, linkCrosshair: 'yes' })).toBe(false);
      expect(bad({ ...four, extra: 1 })).toBe(false);
      expect(bad({ ...four, panes: [pane('BTCUSD', '2h'), pane('A', '1m'), pane('B', '1m'), pane('C', '1m')] })).toBe(false);
      expect(bad({ ...four, panes: [{ instrument: 'BTC USD', timeframe: '1h' }, pane('A', '1m'), pane('B', '1m'), pane('C', '1m')] })).toBe(false);
      expect(bad({ ...four, panes: [{ ...pane('BTCUSD', '1h'), x: 1 }, pane('A', '1m'), pane('B', '1m'), pane('C', '1m')] })).toBe(false);
      expect(bad('four')).toBe(false);
      expect(bad(null)).toBe(false);
    });
  });

  describe('log scale (UI-12)', () => {
    it('accepts true or false beside the other fields, and none', () => {
      expect(parsePreferences({ logScale: true, instrument: 'BTCUSD' })).toEqual({ ok: true, value: { instrument: 'BTCUSD', logScale: true } });
      expect(parsePreferences({ logScale: false })).toEqual({ ok: true, value: { logScale: false } });
      expect(parsePreferences({})).toEqual({ ok: true, value: {} });
    });

    it('refuses anything but a boolean', () => {
      for (const logScale of ['true', 1, null, {}]) expect(parsePreferences({ logScale }).ok).toBe(false);
    });
  });
});
