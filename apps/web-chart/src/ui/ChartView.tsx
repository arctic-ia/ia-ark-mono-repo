// The KLineChart canvas. It only binds: bars come from ChartFeed (one
// BarSeries at a time over the shared LiveConnection). KLineChart's built-in
// indicators stay off (none is ever created): indicators are drawn from the
// server's output by IndicatorLayer (M3-05), as overlays on this chart. The
// trader's drawings (UI-01) are KLineChart overlays kept by DrawingLayer.

import type { BacktestTradeView, InstrumentInfo } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';
import type { Chart } from 'klinecharts';
import { dispose, init } from 'klinecharts';
import { useEffect, useRef } from 'react';

import { ChartFeed } from '../chart/chart-feed.js';
import { LinkedCrosshair } from '../chart/crosshair-link.js';
import type { ChartType } from '../chart/chart-type.js';
import type { DrawingLayer } from '../chart/drawing-layer.js';
import { registerDrawingTemplates } from '../chart/drawing-templates.js';
import type { ShownIndicator } from '../chart/indicator-layer.js';
import type { ShownImport } from '../chart/import-layer.js';
import { ImportLayer } from '../chart/import-layer.js';
import { IndicatorLayer } from '../chart/indicator-layer.js';
import { registerOutputTemplate } from '../chart/output-template.js';
import { periodOf } from '../chart/periods.js';
import { TradeLayer } from '../chart/trade-layer.js';
import { BarSeries } from '../data/bar-series.js';
import type { SeriesEvent, SeriesStatus } from '../data/bar-series.js';
import type { LiveConnection } from '../data/live-connection.js';
import type { PlatformClient } from '../data/platform-client.js';
import type { MatchReport } from '../import/compare.js';

declare global {
  interface Window {
    /** The chart, for the end-to-end tests to read its bars (read-only use). */
    __aiaChart?: Chart;
    /** Every chart of the layout (UI-21), by pane, for the end-to-end tests. */
    __aiaCharts?: (Chart | undefined)[];
  }
}

export interface ChartViewProps {
  readonly client: PlatformClient;
  readonly live: LiveConnection;
  readonly instrument: InstrumentInfo;
  readonly timeframe: Timeframe;
  readonly onStatus: (status: SeriesStatus) => void;
  /** The indicators to draw, with their accepted settings. */
  readonly indicators?: readonly ShownIndicator[];
  /** Told when an indicator could not be drawn, and again (undefined) once it is. */
  readonly onIndicatorError?: (indicatorId: string, message: string | undefined) => void;
  /** The trader's drawings (UI-01), attached to this chart while it exists. */
  readonly drawings?: DrawingLayer | undefined;
  /** Every event of the shown series (the freshness badge, UI-02). */
  readonly onActivity?: (event: SeriesEvent) => void;
  /** Imported TradingView chart data to draw over the bars (UI-03). */
  readonly imported?: ShownImport | undefined;
  /** How the import matches the chart's bars; undefined while it is not on this chart. */
  readonly onImportReport?: ((report: MatchReport | undefined) => void) | undefined;
  /** A backtest trade to mark on the chart (UI-06), or none. */
  readonly trade?: BacktestTradeView | undefined;
  /** Which pane of the layout this is (UI-21); 0 for the only chart. */
  readonly index?: number;
  /** Whether this is the pane the toolbar drives: `window.__aiaChart` points at it. */
  readonly active?: boolean;
  /** The mouse is over this chart at this bar time (ms), or left it (undefined); only while the crosshair link is on. */
  readonly onCrosshair?: ((timestamp: number | undefined) => void) | undefined;
  /** Another pane's crosshair, as a bar time, to show here; undefined for none. */
  readonly linkedCrosshair?: number | undefined;
  /** Candles, a line, or Heikin Ashi bars (UI-11); candles when left out. */
  readonly chartType?: ChartType;
  /** Told when this pane's chart exists (and with undefined when it goes), for the image export (UI-14). */
  readonly onChart?: ((chart: Chart | undefined) => void) | undefined;
  /** A logarithmic price axis (UI-12); the normal one when left out. */
  readonly logScale?: boolean;
}

const NONE: readonly ShownIndicator[] = [];

export function ChartView({ client, live, instrument, timeframe, onStatus, indicators = NONE, onIndicatorError, drawings, onActivity, imported, onImportReport, trade, index = 0, active = true, onCrosshair, linkedCrosshair, chartType = 'candles', logScale = false, onChart }: ChartViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<Chart | null>(null);
  const layer = useRef<IndicatorLayer | null>(null);
  const status = useRef(onStatus);
  status.current = onStatus;
  const indicatorError = useRef(onIndicatorError);
  indicatorError.current = onIndicatorError;
  const activity = useRef(onActivity);
  activity.current = onActivity;
  const importReport = useRef(onImportReport);
  importReport.current = onImportReport;
  const importLayer = useRef<ImportLayer | null>(null);
  const tradeLayer = useRef<TradeLayer | null>(null);
  const shownTrade = useRef(trade);
  shownTrade.current = trade;
  const crosshair = useRef(onCrosshair);
  crosshair.current = onCrosshair;
  const linked = useRef<LinkedCrosshair | null>(null);
  const isActive = useRef(active);
  isActive.current = active;
  const chartCallback = useRef(onChart);
  chartCallback.current = onChart;
  const log = useRef(logScale);
  log.current = logScale;
  const type = useRef(chartType);
  type.current = chartType;
  /** Whether the bars the chart holds are Heikin Ashi, to know when a change needs them handed over again. */
  const haApplied = useRef(false);

  useEffect(() => {
    const element = container.current;
    if (element === null) return undefined;
    const created = init(element);
    if (created === null) return undefined;
    chart.current = created;
    const feed = new ChartFeed({
      onActivity: (e) => {
        activity.current?.(e);
        // After the chart has taken the new bars: compare the import again.
        if (e.type === 'reset') queueMicrotask(() => importLayer.current?.refresh());
      },
      chart: () => chart.current ?? undefined,
      heikinAshi: () => type.current === 'heikin-ashi',
      // Steady under frequent resyncs: one reload per 2 s at most, applying only what changed.
      newSeries: (symbol, tf, handlers) =>
        new BarSeries(symbol, tf, { live, history: (s, t, before, limit) => client.history(s, t, before, limit), minReloadGapMs: 2_000, quietReloads: true, ...handlers }),
      onStatus: (s) => status.current(s),
      // The indicator line follows the bars back, as far as the outputs route allows.
      onOlder: () => layer.current?.moreBars(),
    });
    created.setDataLoader(feed);
    registerOutputTemplate();
    haApplied.current = type.current === 'heikin-ashi';
    created.overrideYAxis({ paneId: 'candle_pane', name: log.current ? 'logarithm' : 'normal' });
    created.setStyles({ candle: { type: type.current === 'line' ? 'area' : 'candle_solid' } });
    layer.current = new IndicatorLayer({
      chart: () => chart.current ?? undefined,
      fetch: (id, request) => client.indicatorOutputs(id, request),
      onError: (id, message) => indicatorError.current?.(id, message),
      scope: `p${index}`,
    });
    importLayer.current = new ImportLayer({ chart: () => chart.current ?? undefined, onReport: (r) => importReport.current?.(r) });
    tradeLayer.current = new TradeLayer(() => chart.current ?? undefined);
    tradeLayer.current.show(shownTrade.current);
    registerDrawingTemplates();
    drawings?.attach(created);
    chartCallback.current?.(created);
    if (isActive.current) window.__aiaChart = created;
    (window.__aiaCharts ??= [])[index] = created;
    linked.current = new LinkedCrosshair(() => chart.current ?? undefined);
    // The mouse over this chart, as a bar time: told to the others when the crosshair link is on.
    const onMove = (data: unknown) => {
      if (crosshair.current === undefined) return;
      const { x } = data as { x?: number };
      if (x === undefined) return crosshair.current(undefined);
      // The event has the pixel; the bar time under it is what the other panes need.
      const [point] = [created.convertFromPixel([{ x }], { paneId: 'candle_pane' })].flat();
      crosshair.current(typeof point?.timestamp === 'number' ? point.timestamp : undefined);
    };
    created.subscribeAction('onCrosshairChange', onMove);
    const onLeave = () => crosshair.current?.(undefined);
    element.addEventListener('mouseleave', onLeave);
    const resize = new ResizeObserver(() => created.resize());
    resize.observe(element);
    return () => {
      resize.disconnect();
      created.unsubscribeAction('onCrosshairChange', onMove);
      element.removeEventListener('mouseleave', onLeave);
      chartCallback.current?.(undefined);
      linked.current = null;
      if (window.__aiaCharts?.[index] === created) delete window.__aiaCharts[index];
      drawings?.attach(undefined);
      layer.current?.dispose();
      layer.current = null;
      importLayer.current?.dispose();
      importLayer.current = null;
      tradeLayer.current = null;
      feed.dispose();
      dispose(element);
      chart.current = null;
      if (window.__aiaChart === created) delete window.__aiaChart;
    };
  }, [client, live, drawings, index]);

  // The toolbar drives the active pane; the tests read its chart.
  useEffect(() => {
    if (active && chart.current !== null) window.__aiaChart = chart.current;
  }, [active]);

  useEffect(() => {
    linked.current?.show(linkedCrosshair);
  }, [linkedCrosshair]);

  // The chart type: candles or a line is a style; Heikin Ashi hands the chart converted bars, from the series, with no request.
  useEffect(() => {
    const chartNow = chart.current;
    if (chartNow === null) return;
    chartNow.setStyles({ candle: { type: chartType === 'line' ? 'area' : 'candle_solid' } });
    const ha = chartType === 'heikin-ashi';
    if (ha !== haApplied.current) {
      haApplied.current = ha;
      chartNow.resetData();
    }
  }, [chartType]);

  // The price axis: logarithmic or normal.
  useEffect(() => {
    chart.current?.overrideYAxis({ paneId: 'candle_pane', name: logScale ? 'logarithm' : 'normal' });
  }, [logScale]);

  const { symbol, pricePrecision, volumePrecision } = instrument;
  useEffect(() => {
    chart.current?.setSymbol({ ticker: symbol, pricePrecision, volumePrecision });
    drawings?.show(symbol);
  }, [client, live, drawings, symbol, pricePrecision, volumePrecision]);

  useEffect(() => {
    chart.current?.setPeriod(periodOf(timeframe));
  }, [client, live, timeframe]);

  useEffect(() => {
    layer.current?.show({ instrument: symbol, timeframe, pricePrecision }, indicators);
  }, [client, live, symbol, timeframe, pricePrecision, indicators]);

  useEffect(() => {
    importLayer.current?.show({ instrument: symbol, timeframe, pricePrecision }, imported);
  }, [client, live, symbol, timeframe, pricePrecision, imported]);

  useEffect(() => {
    tradeLayer.current?.show(trade);
  }, [client, live, trade]);

  return <div ref={container} className="chart" data-testid="chart" />;
}
