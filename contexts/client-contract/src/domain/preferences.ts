// Saved chart preferences as clients see them (M2-13). The rules are the
// preferences context's (parsePreferences). Pure.
//
//   GET /preferences   200 ChartPreferencesDto (empty when nothing saved) · 401 · 404 for an agent key
//   PUT /preferences   ChartPreferencesDto, the whole record  204 · 400 invalid_preferences · 401 · 403 read_only
//
// Only a signed-in person has preferences; agent keys are read-only.

import type { Timeframe } from '@aia/shared-kernel';

/** One chart of a multi-chart layout (UI-21). */
export interface PaneChoiceDto {
  readonly instrument: string;
  readonly timeframe: Timeframe;
}

/** The charts on screen (UI-21): single, two side by side, two stacked, or four in a grid. `panes` has 1, 2, 2 or 4 entries to match. */
export interface ChartLayoutDto {
  readonly kind: 'single' | 'two-wide' | 'two-tall' | 'four';
  readonly panes: readonly PaneChoiceDto[];
  /** Index of the active pane. */
  readonly active: number;
  readonly linkInstrument: boolean;
  readonly linkCrosshair: boolean;
}

export interface ChartPreferencesDto {
  /** The last instrument shown, for example BTCUSD. */
  readonly instrument?: string;
  readonly timeframe?: Timeframe;
  /** Saved now, applied once the chart has themes (M2-12). */
  readonly theme?: 'light' | 'dark';
  /** The multi-chart layout (UI-21); absent means one chart. `instrument` and `timeframe` mirror the active pane. */
  readonly layout?: ChartLayoutDto;
  /** The price axis is logarithmic (UI-12); absent means the normal axis. */
  readonly logScale?: boolean;
}
