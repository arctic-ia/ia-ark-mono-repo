import type { ChartPreferencesDto, InstrumentInfo } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';
import { describe, expect, it } from 'vitest';

import { activate, changeKind, setInstrument, setLinkCrosshair, setLinkInstrument, setTimeframe, singleLayout, startingLayout, toSaved } from './layout.js';

const ALL: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1D', '1W', '1M'];
const instrument = (symbol: string, included: Timeframe[] = ALL): InstrumentInfo => ({ symbol, kind: 'crypto', timeframes: ALL, included, pricePrecision: 2, volumePrecision: 0 });
const BTC = instrument('BTCUSD');
const ETH = instrument('ETHUSD');
const NVDA = instrument('NVDA', ['1D', '1W']);
const LOCKED = instrument('TSLA', []);
const LIST = [BTC, ETH, NVDA, LOCKED];
const pane = (symbol: string, timeframe: Timeframe) => ({ symbol, timeframe });

describe('layout model (UI-21)', () => {
  it('a bigger layout adds panes that start on the active pane; a smaller one keeps the first panes', () => {
    const one = singleLayout(pane('BTCUSD', '1h'));
    const four = changeKind(one, 'four');
    expect(four.panes).toEqual([pane('BTCUSD', '1h'), pane('BTCUSD', '1h'), pane('BTCUSD', '1h'), pane('BTCUSD', '1h')]);
    const edited = setTimeframe(setInstrument(four, 1, ETH), 1, '5m');
    const two = changeKind(edited, 'two-wide');
    expect(two.panes).toEqual([pane('BTCUSD', '1h'), pane('ETHUSD', '5m')]);
    expect(changeKind(two, 'single').panes).toEqual([pane('BTCUSD', '1h')]);
  });

  it('keeps the active pane when it still exists, else the first', () => {
    const four = activate(changeKind(singleLayout(pane('BTCUSD', '1h')), 'four'), 3);
    expect(changeKind(four, 'four').active).toBe(3);
    expect(changeKind(four, 'two-tall').active).toBe(0);
  });

  it('a new instrument changes only its pane, keeping that pane\'s timeframe where the instrument has it', () => {
    const two = changeKind(singleLayout(pane('BTCUSD', '5m')), 'two-wide');
    const next = setInstrument(two, 1, ETH);
    expect(next.panes).toEqual([pane('BTCUSD', '5m'), pane('ETHUSD', '5m')]);
    // NVDA's plan has no 5m: the pane takes that instrument's default.
    expect(setInstrument(two, 0, NVDA).panes[0]).toEqual(pane('NVDA', '1D'));
  });

  it('refuses an instrument the plan does not include', () => {
    const one = singleLayout(pane('BTCUSD', '1h'));
    expect(setInstrument(one, 0, LOCKED)).toBe(one);
  });

  it('with the instrument link on, every pane changes instrument and keeps its own timeframe', () => {
    let state = changeKind(singleLayout(pane('BTCUSD', '1h')), 'four');
    state = setTimeframe(setTimeframe(state, 1, '5m'), 2, '1D');
    state = setLinkInstrument(state, true, LIST);
    state = setInstrument(state, 0, ETH);
    expect(state.panes).toEqual([pane('ETHUSD', '1h'), pane('ETHUSD', '5m'), pane('ETHUSD', '1D'), pane('ETHUSD', '1h')]);
  });

  it('turning the instrument link on makes every pane show the active pane\'s instrument', () => {
    let state = changeKind(singleLayout(pane('BTCUSD', '1h')), 'two-wide');
    state = setInstrument(state, 1, ETH);
    state = activate(state, 1);
    expect(setLinkInstrument(state, true, LIST).panes.map((p) => p.symbol)).toEqual(['ETHUSD', 'ETHUSD']);
    expect(setLinkInstrument(state, false, LIST).panes.map((p) => p.symbol)).toEqual(['BTCUSD', 'ETHUSD']);
  });

  it('a timeframe change touches one pane; the crosshair link is a flag', () => {
    const two = changeKind(singleLayout(pane('BTCUSD', '1h')), 'two-tall');
    expect(setTimeframe(two, 1, '4h').panes).toEqual([pane('BTCUSD', '1h'), pane('BTCUSD', '4h')]);
    expect(setLinkCrosshair(two, true).linkCrosshair).toBe(true);
  });

  it('saves the active pane as the plain instrument and timeframe, and a single chart with no layout', () => {
    expect(toSaved(singleLayout(pane('BTCUSD', '1h')), 'dark')).toEqual({ instrument: 'BTCUSD', timeframe: '1h', theme: 'dark' });
    const two = activate(setInstrument(changeKind(singleLayout(pane('BTCUSD', '1h')), 'two-wide'), 1, ETH), 1);
    expect(toSaved(two)).toEqual({
      instrument: 'ETHUSD',
      timeframe: '1h',
      layout: { kind: 'two-wide', panes: [{ instrument: 'BTCUSD', timeframe: '1h' }, { instrument: 'ETHUSD', timeframe: '1h' }], active: 1, linkInstrument: false, linkCrosshair: false },
    });
  });

  it('opens on the saved layout, each pane checked against the plan', () => {
    const saved: ChartPreferencesDto = {
      instrument: 'ETHUSD',
      timeframe: '1h',
      layout: {
        kind: 'four',
        panes: [
          { instrument: 'BTCUSD', timeframe: '1h' },
          { instrument: 'ETHUSD', timeframe: '5m' },
          { instrument: 'TSLA', timeframe: '1D' }, // not on the plan any more
          { instrument: 'NVDA', timeframe: '1m' }, // instrument fine, timeframe not included: its default
        ],
        active: 1,
        linkInstrument: true,
        linkCrosshair: true,
      },
    };
    const state = startingLayout(LIST, saved);
    expect(state?.kind).toBe('four');
    expect(state?.panes).toEqual([pane('BTCUSD', '1h'), pane('ETHUSD', '5m'), pane('ETHUSD', '1h'), pane('NVDA', '1D')]);
    expect(state).toMatchObject({ active: 1, linkInstrument: true, linkCrosshair: true });
  });

  it('opens on one chart when an embedding page asked for something, or nothing was saved', () => {
    const saved: ChartPreferencesDto = { layout: { kind: 'two-wide', panes: [{ instrument: 'BTCUSD', timeframe: '1h' }, { instrument: 'ETHUSD', timeframe: '1h' }], active: 0, linkInstrument: false, linkCrosshair: false } };
    expect(startingLayout(LIST, saved, { instrument: 'ETHUSD', timeframe: '5m' })).toEqual(singleLayout(pane('ETHUSD', '5m')));
    // An empty request asks for nothing: the saved layout stands.
    expect(startingLayout(LIST, saved, {})?.kind).toBe('two-wide');
    expect(startingLayout(LIST, {})?.kind).toBe('single');
    expect(startingLayout([LOCKED], {})).toBeUndefined();
  });
});
