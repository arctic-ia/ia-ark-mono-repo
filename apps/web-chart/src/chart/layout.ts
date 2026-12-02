// The charts on screen (UI-21): how many, how they are laid out, what each
// shows, which one the toolbar drives, and the two optional links. Pure: every
// change returns a new state, and what is saved with the preferences is made
// from it (toSaved) and checked against the caller's plan on the way back
// (fromSaved), since plans change after a save.

import type { ChartLayoutDto, ChartPreferencesDto, InstrumentInfo } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';

import { defaultTimeframe, startingChoice } from '../ui/starting-choice.js';

export type LayoutKind = ChartLayoutDto['kind'];

export const LAYOUT_KINDS: readonly { readonly kind: LayoutKind; readonly label: string; readonly panes: number }[] = [
  { kind: 'single', label: '1 chart', panes: 1 },
  { kind: 'two-wide', label: '2 side by side', panes: 2 },
  { kind: 'two-tall', label: '2 stacked', panes: 2 },
  { kind: 'four', label: '4 in a grid', panes: 4 },
];

export interface PaneState {
  readonly symbol: string;
  readonly timeframe: Timeframe;
}

export interface LayoutState {
  readonly kind: LayoutKind;
  readonly panes: readonly PaneState[];
  /** Index of the pane the toolbar drives. */
  readonly active: number;
  readonly linkInstrument: boolean;
  readonly linkCrosshair: boolean;
}

export const paneCount = (kind: LayoutKind): number => LAYOUT_KINDS.find((k) => k.kind === kind)?.panes ?? 1;

export function singleLayout(pane: PaneState): LayoutState {
  return { kind: 'single', panes: [pane], active: 0, linkInstrument: false, linkCrosshair: false };
}

/** The timeframe a pane keeps when its instrument changes: its own if the new instrument serves and includes it, else the default. */
function keepTimeframe(info: InstrumentInfo, timeframe: Timeframe): Timeframe | undefined {
  return info.included.includes(timeframe) ? timeframe : defaultTimeframe(info);
}

/** Another layout. Panes that stay keep what they show; new ones start on the active pane's choice; the active pane stays if it still exists. */
export function changeKind(state: LayoutState, kind: LayoutKind): LayoutState {
  const count = paneCount(kind);
  const source = state.panes[state.active] ?? state.panes[0];
  if (source === undefined) return state;
  const panes = Array.from({ length: count }, (_, i) => state.panes[i] ?? source);
  return { ...state, kind, panes, active: state.active < count ? state.active : 0 };
}

export function activate(state: LayoutState, index: number): LayoutState {
  return index < 0 || index >= state.panes.length || index === state.active ? state : { ...state, active: index };
}

/**
 * A pane shows another instrument. With the link on, every pane does; each keeps its own timeframe where
 * the new instrument serves it. An instrument the plan does not include is not chosen.
 */
export function setInstrument(state: LayoutState, index: number, info: InstrumentInfo): LayoutState {
  if (info.included.length === 0 || index < 0 || index >= state.panes.length) return state;
  const panes = state.panes.map((pane, i) => {
    if (i !== index && !state.linkInstrument) return pane;
    const timeframe = keepTimeframe(info, pane.timeframe);
    return timeframe === undefined ? pane : { symbol: info.symbol, timeframe };
  });
  return { ...state, panes };
}

export function setTimeframe(state: LayoutState, index: number, timeframe: Timeframe): LayoutState {
  const pane = state.panes[index];
  if (pane === undefined || pane.timeframe === timeframe) return state;
  return { ...state, panes: state.panes.map((p, i) => (i === index ? { ...p, timeframe } : p)) };
}

/** Turning the instrument link on makes every pane show the active pane's instrument. */
export function setLinkInstrument(state: LayoutState, on: boolean, instruments: readonly InstrumentInfo[]): LayoutState {
  if (state.linkInstrument === on) return state;
  const next = { ...state, linkInstrument: on };
  const info = instruments.find((i) => i.symbol === state.panes[state.active]?.symbol);
  return on && info !== undefined ? setInstrument(next, state.active, info) : next;
}

export function setLinkCrosshair(state: LayoutState, on: boolean): LayoutState {
  return state.linkCrosshair === on ? state : { ...state, linkCrosshair: on };
}

/** What goes into the saved preferences: the layout, and the active pane as the plain instrument and timeframe. */
export function toSaved(state: LayoutState, theme?: ChartPreferencesDto['theme']): ChartPreferencesDto {
  const active = state.panes[state.active] ?? state.panes[0];
  return {
    ...(active === undefined ? {} : { instrument: active.symbol, timeframe: active.timeframe }),
    ...(theme === undefined ? {} : { theme }),
    ...(state.kind === 'single'
      ? {}
      : {
          layout: {
            kind: state.kind,
            panes: state.panes.map((p) => ({ instrument: p.symbol, timeframe: p.timeframe })),
            active: state.active,
            linkInstrument: state.linkInstrument,
            linkCrosshair: state.linkCrosshair,
          },
        }),
  };
}

/** Whether two layouts would be saved the same. */
export const sameSaved = (a: LayoutState, b: LayoutState): boolean => JSON.stringify(toSaved(a)) === JSON.stringify(toSaved(b));

/**
 * The layout to open on. An embedding page's request (M2-11) means one chart. Otherwise the saved layout, each
 * pane checked against the plan: a pane the plan no longer includes falls back to the starting choice.
 */
export function startingLayout(instruments: readonly InstrumentInfo[], saved: ChartPreferencesDto = {}, requested?: ChartPreferencesDto): LayoutState | undefined {
  const fallback = startingChoice(instruments, saved, requested);
  if (fallback === undefined || fallback.timeframe === undefined) return undefined;
  const single = singleLayout({ symbol: fallback.symbol, timeframe: fallback.timeframe });
  const layout = saved.layout;
  // An embedding page's request is one chart; an empty request (the usual case) asks for nothing.
  const asked = requested?.instrument !== undefined || requested?.timeframe !== undefined;
  if (layout === undefined || asked) return single;
  const panes = layout.panes.map((p): PaneState => {
    const choice = startingChoice(instruments, { instrument: p.instrument, timeframe: p.timeframe });
    return choice?.timeframe === undefined || choice.symbol !== p.instrument ? { symbol: fallback.symbol, timeframe: fallback.timeframe as Timeframe } : { symbol: choice.symbol, timeframe: choice.timeframe };
  });
  return { kind: layout.kind, panes, active: layout.active, linkInstrument: layout.linkInstrument, linkCrosshair: layout.linkCrosshair };
}
