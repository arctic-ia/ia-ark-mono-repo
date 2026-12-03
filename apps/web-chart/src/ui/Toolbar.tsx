// Instrument and timeframe pickers. What is offered comes from GET
// /instruments: timeframes not served are left out, and ones the caller's
// plan does not include are shown locked. The indicator picker (M3-02) lists
// GET /indicators and is left out while there are none.

import type { InstrumentInfo } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';

import type { ChartType } from '../chart/chart-type.js';
import { CHART_TYPES } from '../chart/chart-type.js';
import type { LayoutKind, LayoutState } from '../chart/layout.js';
import { LAYOUT_KINDS } from '../chart/layout.js';
import type { Session } from './AuthGate.js';

export interface ToolbarProps {
  readonly instruments: readonly InstrumentInfo[];
  readonly instrument: InstrumentInfo;
  readonly timeframe: Timeframe;
  readonly onInstrument: (symbol: string) => void;
  readonly onTimeframe: (tf: Timeframe) => void;
  readonly indicators?: readonly { readonly id: string; readonly name: string }[];
  /** Opens the settings dialog of the chosen indicator. */
  readonly onIndicator?: (id: string) => void;
  /** The signed-in account and Sign out (M2-14); none in developer access. */
  readonly session?: Session | undefined;
  /** Opens the file picker for a TradingView export (UI-03). */
  readonly onImport?: () => void;
  /** Opens the backtest panel (UI-06); a button only while there are indicators to test. */
  readonly onBacktest?: () => void;
  readonly backtestOpen?: boolean;
  /** Opens the list of what the chart offers (UI-07). */
  readonly onFeatures?: () => void;
  /** Candles, line or Heikin Ashi (UI-11). */
  readonly chartType?: ChartType;
  readonly onChartType?: (type: ChartType) => void;
  /** Downloads the chart as an image (UI-14). */
  readonly onExport?: () => void;
  /** A logarithmic price axis (UI-12). */
  readonly logScale?: boolean;
  readonly onLogScale?: (on: boolean) => void;
  /** The charts on screen (UI-21) and how to change them; left out in an embed. */
  readonly layout?: LayoutState;
  readonly onLayout?: (kind: LayoutKind) => void;
  readonly onLinkInstrument?: (on: boolean) => void;
  readonly onLinkCrosshair?: (on: boolean) => void;
}

export function Toolbar({ instruments, instrument, timeframe, onInstrument, onTimeframe, indicators = [], onIndicator, session, onImport, onBacktest, backtestOpen = false, onFeatures, chartType, onChartType, logScale, onLogScale, onExport, layout, onLayout, onLinkInstrument, onLinkCrosshair }: ToolbarProps) {
  return (
    <div className="toolbar">
      <select aria-label="Instrument" data-testid="instrument" value={instrument.symbol} onChange={(e) => onInstrument(e.target.value)}>
        {instruments.map((i) => (
          <option key={i.symbol} value={i.symbol} disabled={i.included.length === 0}>
            {i.symbol}
            {i.timeframes.length === 0 ? ' (not served yet)' : i.included.length === 0 ? ' (locked)' : ''}
          </option>
        ))}
      </select>
      <div className="timeframes" role="group" aria-label="Timeframe">
        {instrument.timeframes.map((tf) => {
          const locked = !instrument.included.includes(tf);
          return (
            <button
              key={tf}
              type="button"
              data-testid={`tf-${tf}`}
              aria-pressed={tf === timeframe}
              disabled={locked}
              title={locked ? 'Not included in your plan' : undefined}
              onClick={() => onTimeframe(tf)}
            >
              {tf}
            </button>
          );
        })}
      </div>
      {layout !== undefined && onLayout !== undefined && (
        <select aria-label="Layout" data-testid="layout" value={layout.kind} onChange={(e) => onLayout(e.target.value as LayoutKind)}>
          {LAYOUT_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      )}
      {layout !== undefined && layout.kind !== 'single' && (
        <>
          <label className="link-toggle">
            <input type="checkbox" data-testid="link-instrument" checked={layout.linkInstrument} onChange={(e) => onLinkInstrument?.(e.target.checked)} /> Same instrument
          </label>
          <label className="link-toggle">
            <input type="checkbox" data-testid="link-crosshair" checked={layout.linkCrosshair} onChange={(e) => onLinkCrosshair?.(e.target.checked)} /> Shared crosshair
          </label>
        </>
      )}
      {chartType !== undefined && onChartType !== undefined && (
        <select aria-label="Chart type" data-testid="chart-type" value={chartType} onChange={(e) => onChartType(e.target.value as ChartType)}>
          {CHART_TYPES.map((t) => (
            <option key={t.type} value={t.type}>
              {t.label}
            </option>
          ))}
        </select>
      )}
      {logScale !== undefined && onLogScale !== undefined && (
        <button type="button" data-testid="log-scale" aria-pressed={logScale} title="Logarithmic price scale" onClick={() => onLogScale(!logScale)}>
          Log
        </button>
      )}
      {indicators.length > 0 && onIndicator !== undefined && (
        // Always shows its prompt: choosing an indicator opens its dialog.
        <select aria-label="Indicators" data-testid="indicators" value="" onChange={(e) => e.target.value !== '' && onIndicator(e.target.value)}>
          <option value="">Indicators…</option>
          {indicators.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      )}
      {indicators.length > 0 && onBacktest !== undefined && (
        <button type="button" data-testid="backtest-open" aria-pressed={backtestOpen} title="Test an indicator's entries on past bars" onClick={onBacktest}>
          Backtest
        </button>
      )}
      {onImport !== undefined && (
        <button type="button" data-testid="import-tradingview" title="Import chart data (.csv) or a watchlist (.txt) exported from TradingView" onClick={onImport}>
          Import from TradingView
        </button>
      )}
      {onExport !== undefined && (
        <button type="button" data-testid="export-image" title="Download the chart as a PNG image" onClick={onExport}>
          Image
        </button>
      )}
      {onFeatures !== undefined && (
        <button type="button" data-testid="features-open" title="What this chart offers" onClick={onFeatures}>
          Features
        </button>
      )}
      {session !== undefined && (
        <div className="account">
          <span data-testid="account-email">{session.account.email}</span>
          <button type="button" data-testid="sign-out" onClick={session.signOut}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
