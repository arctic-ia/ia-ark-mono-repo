// A stand-in indicator that puts four markers on every bar, for the marker
// spacing tests (UI-08): two below the bar and two above, each with a text.
// Not a real indicator and never registered by main.ts. Real indicator source
// lives in agentic-investanswers-indicators (CLAUDE.md rule 5).

import type { IndicatorDefinition } from '@aia/indicators';

export const markersDemo: IndicatorDefinition<null> = {
  id: 'markersDemo',
  version: '1',
  name: 'Markers demo (tests only)',
  inputs: [],
  outputs: [
    { kind: 'marker', key: 'a', label: 'A' },
    { kind: 'marker', key: 'b', label: 'B' },
    { kind: 'marker', key: 'c', label: 'C' },
    { kind: 'marker', key: 'd', label: 'D' },
  ],
  init: () => null,
  step: (state, bar) => ({
    state,
    outputs: {
      a: { side: 'below', price: bar.low, text: 'A' },
      b: { side: 'below', price: bar.low, text: 'B' },
      c: { side: 'above', price: bar.high, text: 'C' },
      d: { side: 'above', price: bar.high, text: 'D' },
    },
  }),
};
