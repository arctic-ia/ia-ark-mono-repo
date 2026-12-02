// A user's saved chart preferences (M2-13): the last instrument and timeframe
// shown, and the theme (applied once M2-12 brings themes). Every field is
// optional: nothing saved yet means the chart's own defaults. Whether a saved
// instrument and timeframe are still on the user's plan is checked by the
// chart at load, not here, since plans change after a save. Pure.

import type { Timeframe } from '@aia/shared-kernel';
import { isTimeframe } from '@aia/shared-kernel';

export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** How many charts are shown, and how they are laid out (UI-21). */
export const LAYOUT_KINDS = ['single', 'two-wide', 'two-tall', 'four'] as const;
export type LayoutKind = (typeof LAYOUT_KINDS)[number];

/** How many panes each layout has. */
export const PANES_OF: Readonly<Record<LayoutKind, number>> = { single: 1, 'two-wide': 2, 'two-tall': 2, four: 4 };

export interface PaneChoice {
  readonly instrument: string;
  readonly timeframe: Timeframe;
}

/** The charts on screen (UI-21): one choice per pane, which one is active, and the two optional links. */
export interface ChartLayout {
  readonly kind: LayoutKind;
  readonly panes: readonly PaneChoice[];
  /** Index of the active pane. */
  readonly active: number;
  /** A new instrument in any pane changes every pane. */
  readonly linkInstrument: boolean;
  /** The crosshair shows at the same bar time in every pane. */
  readonly linkCrosshair: boolean;
}

export interface ChartPreferences {
  readonly instrument?: string;
  readonly timeframe?: Timeframe;
  readonly theme?: Theme;
  /** The price axis is logarithmic (UI-12); absent means the normal axis. */
  readonly logScale?: boolean;
  /** Absent means one chart. `instrument` and `timeframe` mirror the active pane. */
  readonly layout?: ChartLayout;
}

/** Our instrument symbols (BTCUSD, NVDA): short, letters, digits and a few separators. */
const SYMBOL = /^[A-Za-z0-9._:-]{1,32}$/;

const FIELDS = new Set(['instrument', 'timeframe', 'theme', 'layout', 'logScale']);

export type PreferencesParse = { readonly ok: true; readonly value: ChartPreferences } | { readonly ok: false; readonly message: string };

const isTheme = (value: string): value is Theme => (THEMES as readonly string[]).includes(value);

const isKind = (value: string): value is LayoutKind => (LAYOUT_KINDS as readonly string[]).includes(value);

/** Checks a layout: a known kind with exactly its number of panes, each well formed, an active pane that exists, and only the known fields. */
function parseLayout(input: unknown): { readonly ok: true; readonly value: ChartLayout } | { readonly ok: false; readonly message: string } {
  const bad = (message: string) => ({ ok: false as const, message: `layout: ${message}` });
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return bad('send an object');
  const fields = input as Record<string, unknown>;
  const extra = Object.keys(fields).find((name) => !['kind', 'panes', 'active', 'linkInstrument', 'linkCrosshair'].includes(name));
  if (extra !== undefined) return bad(`unknown field "${extra}"`);
  const { kind, panes, active, linkInstrument, linkCrosshair } = fields;
  if (typeof kind !== 'string' || !isKind(kind)) return bad(`kind must be one of ${LAYOUT_KINDS.join(', ')}`);
  if (!Array.isArray(panes) || panes.length !== PANES_OF[kind]) return bad(`${kind} has ${PANES_OF[kind]} pane(s)`);
  const parsedPanes: PaneChoice[] = [];
  for (const pane of panes as unknown[]) {
    if (typeof pane !== 'object' || pane === null || Array.isArray(pane)) return bad('each pane is an object');
    const { instrument, timeframe, ...rest } = pane as Record<string, unknown>;
    if (Object.keys(rest).length > 0) return bad(`unknown pane field "${Object.keys(rest)[0]}"`);
    if (typeof instrument !== 'string' || !SYMBOL.test(instrument)) return bad('a pane needs an instrument such as BTCUSD');
    if (typeof timeframe !== 'string' || !isTimeframe(timeframe)) return bad('a pane needs a timeframe');
    parsedPanes.push({ instrument, timeframe });
  }
  if (typeof active !== 'number' || !Number.isInteger(active) || active < 0 || active >= parsedPanes.length) return bad('active must be the index of a pane');
  if (typeof linkInstrument !== 'boolean' || typeof linkCrosshair !== 'boolean') return bad('linkInstrument and linkCrosshair must be true or false');
  return { ok: true, value: { kind, panes: parsedPanes, active, linkInstrument, linkCrosshair } };
}

/** Checks what a client sent: an object with only the known fields, each well formed. */
export function parsePreferences(input: unknown): PreferencesParse {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { ok: false, message: 'send a JSON object' };
  const fields = input as Record<string, unknown>;
  const unknown = Object.keys(fields).find((name) => !FIELDS.has(name));
  if (unknown !== undefined) return { ok: false, message: `unknown field "${unknown}"` };

  const { instrument, timeframe, theme, layout, logScale } = fields;
  if (instrument !== undefined && (typeof instrument !== 'string' || !SYMBOL.test(instrument))) {
    return { ok: false, message: 'instrument must be a symbol such as BTCUSD' };
  }
  if (timeframe !== undefined && (typeof timeframe !== 'string' || !isTimeframe(timeframe))) {
    return { ok: false, message: 'timeframe must be one of 1m, 5m, 15m, 1h, 4h, 1D, 1W, 1M' };
  }
  if (theme !== undefined && (typeof theme !== 'string' || !isTheme(theme))) return { ok: false, message: 'theme must be light or dark' };
  if (logScale !== undefined && typeof logScale !== 'boolean') return { ok: false, message: 'logScale must be true or false' };
  const parsedLayout = layout === undefined ? undefined : parseLayout(layout);
  if (parsedLayout !== undefined && !parsedLayout.ok) return { ok: false, message: parsedLayout.message };
  return {
    ok: true,
    value: {
      ...(parsedLayout === undefined ? {} : { layout: parsedLayout.value }),
      ...(instrument === undefined ? {} : { instrument }),
      ...(timeframe === undefined ? {} : { timeframe }),
      ...(theme === undefined ? {} : { theme }),
      ...(logScale === undefined ? {} : { logScale }),
    } as ChartPreferences,
  };
}
