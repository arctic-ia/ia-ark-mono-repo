// A stand-in indicator that draws entries, for the backtest tests and the e2e
// server (UI-06): not a real indicator and never registered by main.ts. Real
// indicator source lives in agentic-investanswers-indicators (CLAUDE.md rule 5).
//
// A `long` marker on the first up bar (close above open) after a down bar, a
// `short` marker on the first down bar after an up bar, and a line at the
// close. Simple enough to work every trade out by hand.

import type { IndicatorDefinition } from '@aia/indicators';

interface State {
  /** Whether the previous bar closed up (true), down (false), or there was none or it was flat (null). */
  readonly up: boolean | null;
}

export const entriesDemo: IndicatorDefinition<State> = {
  id: 'entriesDemo',
  version: '1',
  name: 'Entries demo (tests only)',
  inputs: [],
  outputs: [
    { kind: 'line', key: 'value', label: 'Close' },
    { kind: 'marker', key: 'long', label: 'Long' },
    { kind: 'marker', key: 'short', label: 'Short' },
  ],
  init: () => ({ up: null }),
  step: (state, bar) => {
    const up = bar.close > bar.open ? true : bar.close < bar.open ? false : null;
    return {
      state: { up },
      outputs: {
        value: bar.close,
        long: up === true && state.up === false ? { side: 'below', price: bar.low, text: 'Long' } : null,
        short: up === false && state.up === true ? { side: 'above', price: bar.high, text: 'Short' } : null,
      },
    };
  },
};
