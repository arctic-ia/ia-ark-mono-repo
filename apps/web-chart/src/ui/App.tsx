// The chart app: pickers, the chart, and a status line (connection state and
// any message from the server, with the upgrade link for a locked choice).
// Indicators (M3-02, M3-05): choosing one opens its settings dialog; Apply
// sends the settings to the server and, once accepted, the chart draws the
// server's output with them. Each shown indicator has a chip to change its
// settings or remove it.
// Drawings (UI-01): the panel left of the chart places the trader's own lines,
// shapes and notes; Delete removes the selected one, Esc cancels placing.
// TradingView import (UI-03): chart data is drawn over our bars with a match
// report (browser only, never stored); a watchlist opens beside the chart.
// Backtest (UI-06): a toolbar button opens a panel beside the chart; a clicked
// trade is marked on the chart, which moves to that run's instrument and timeframe.
// Preferences (M2-13): the chart opens on the instrument and timeframe saved
// for the account, and saves each new choice on the server.
// Several charts (UI-21): a layout of 1, 2 or 4 panes, each with its own instrument and
// timeframe; the toolbar drives the active pane (click a pane to make it active). Two
// optional links: one instrument for all panes, and a shared crosshair. The layout is saved
// with the preferences; the instrument and timeframe saved beside it are the active pane's.
// Embedded (M2-11): `?embed=1` keeps only the pickers, the chart and the
// status line; `?symbol=` and `?timeframe=` choose what it opens on.

import type { BacktestResponse, ChartPreferencesDto, IndicatorSettingsDialog, IndicatorsResponse, InstrumentInfo, SettingsAccepted } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';
import type { Chart } from 'klinecharts';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import type { ChartType } from '../chart/chart-type.js';
import { ChartTypeStore } from '../chart/chart-type.js';
import { DrawingLayer } from '../chart/drawing-layer.js';
import { chartPng, download, exportCaption, exportFileName } from '../chart/image-export.js';
import type { LayoutKind, LayoutState } from '../chart/layout.js';
import { activate, changeKind, setInstrument, setLinkCrosshair, setLinkInstrument, setTimeframe as setPaneTimeframe, startingLayout, toSaved } from '../chart/layout.js';
import { DrawingStore, browserStorage } from '../chart/drawing-store.js';
import { toolByName } from '../chart/drawing-tools.js';
import type { ShownImport } from '../chart/import-layer.js';

import type { ShownIndicator } from '../chart/indicator-layer.js';
import type { SeriesStatus } from '../data/bar-series.js';
import { FreshnessTracker } from '../data/freshness.js';
import type { ConnectionState, LiveConnection } from '../data/live-connection.js';
import type { PlatformClient } from '../data/platform-client.js';
import type { MatchReport } from '../import/compare.js';
import type { ImportedWatchlist } from '../import/tradingview.js';
import { MAX_IMPORT_BYTES, matchInstrument, parseTradingViewFile } from '../import/tradingview.js';
import { WatchlistStore } from '../import/watchlist-store.js';
import type { Session } from './AuthGate.js';
import { ChartView } from './ChartView.js';
import { BacktestPanel } from './BacktestPanel.js';
import { DrawingPanel } from './DrawingPanel.js';
import { FeaturesDialog } from './FeaturesDialog.js';
import { FreshnessBadge } from './FreshnessBadge.js';
import { NoteDialog } from './NoteDialog.js';
import { WatchlistPanel } from './WatchlistPanel.js';
import { SettingsDialog } from './SettingsDialog.js';
import type { EmbedOptions } from './embed-options.js';
import { Toolbar } from './Toolbar.js';

/** The live connection's state, for useSyncExternalStore. */
export interface StateSource {
  get(): ConnectionState;
  subscribe(listener: () => void): () => void;
}

export interface AppProps {
  readonly client: PlatformClient;
  readonly live: LiveConnection;
  readonly connection: StateSource;
  /** The signed-in account; none in developer access. */
  readonly session?: Session | undefined;
  /** Inside another site's page (M2-11); the full chart when left out. */
  readonly embed?: EmbedOptions | undefined;
}

/** Keys typed into a field or a dialog are not chart shortcuts. */
function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('[role="dialog"]') !== null;
}

function hintFor(tool: string | undefined): string | undefined {
  const chosen = tool === undefined ? undefined : toolByName(tool);
  if (chosen === undefined) return undefined;
  const clicks = chosen.clicks === 1 ? 'click the chart' : `click ${chosen.clicks} points on the chart`;
  return `${chosen.label}: ${clicks}. Esc cancels.`;
}

function utcMinute(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

function reportText(report: MatchReport | undefined, precision: number): string {
  if (report === undefined) return '';
  if (report.compared === 0) return 'no bars in common with the chart yet';
  const head = `${report.matched} of ${report.compared} bars match`;
  const d = report.firstDifference;
  if (d === undefined) return head;
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: precision, maximumFractionDigits: precision });
  return `${head} · first difference ${utcMinute(d.time)} UTC, ${d.field} ${fmt(d.ours)} here vs ${fmt(d.theirs)}`;
}

/** The most charts a layout shows. */
const MAX_PANES = 4;

/** How long the chart waits after the last change before saving preferences. */
const SAVE_AFTER_MS = 1_000;

/** What is saved: the layout and the active pane. An embedded chart keeps the saved layout as it was. */
function savedOf(layout: LayoutState, theme: ChartPreferencesDto['theme'], compact: boolean, keep: ChartPreferencesDto['layout'], logScale: boolean): ChartPreferencesDto {
  const body = { ...toSaved(layout, theme), ...(logScale ? { logScale: true } : {}) };
  return compact && keep !== undefined ? { ...body, layout: keep } : body;
}

export function App({ client, live, connection, session, embed }: AppProps) {
  const compact = embed?.compact === true;
  const [instruments, setInstruments] = useState<readonly InstrumentInfo[]>();
  const [failure, setFailure] = useState<string>();
  const [layout, setLayout] = useState<LayoutState>();
  /** The price axis is logarithmic (UI-12), for every chart; saved with the preferences. */
  const [logScale, setLogScale] = useState(false);
  const [statuses, setStatuses] = useState<readonly SeriesStatus[]>([]);
  /** The bar time (ms) the mouse is over in a pane while the crosshair link is on, and which pane it is. */
  const [crosshair, setCrosshair] = useState<{ readonly pane: number; readonly at: number } | undefined>();
  const active = layout?.active ?? 0;
  const symbol = layout?.panes[active]?.symbol;
  const timeframe = layout?.panes[active]?.timeframe;
  const status = statuses[active] ?? { state: 'loading' as const };
  const state = useSyncExternalStore(connection.subscribe, connection.get);
  const [indicators, setIndicators] = useState<IndicatorsResponse['indicators']>([]);
  const [applied, setApplied] = useState<Readonly<Record<string, SettingsAccepted>>>({});
  const [editing, setEditing] = useState<IndicatorSettingsDialog>();
  const [indicatorErrors, setIndicatorErrors] = useState<Readonly<Record<string, string>>>({});
  const [note, setNote] = useState<{ readonly id: string; readonly text: string; readonly isNew: boolean; readonly pane: number; readonly kind: 'note' | 'label' }>();
  const owner = session?.account.id ?? 'local';
  // One set of drawings per pane (UI-21); the panel and the keys work on the active pane's.
  const layers = useMemo(
    () => Array.from({ length: MAX_PANES }, (_, pane) => new DrawingLayer({ store: new DrawingStore(browserStorage, owner), onNote: (id, text, isNew, kind) => setNote({ id, text, isNew, kind, pane }) })),
    [owner],
  );
  const drawings = layers[active] ?? (layers[0] as DrawingLayer);
  const drawing = useSyncExternalStore(drawings.subscribe, drawings.get);
  const trackers = useMemo(() => Array.from({ length: MAX_PANES }, () => new FreshnessTracker()), []);
  const freshness = trackers[active] ?? (trackers[0] as FreshnessTracker);
  const chartTypes = useMemo(() => new ChartTypeStore(browserStorage, owner), [owner]);
  const [chartType, setChartType] = useState<ChartType>(() => chartTypes.load());
  useEffect(() => setChartType(chartTypes.load()), [chartTypes]);
  const watchlists = useMemo(() => new WatchlistStore(browserStorage, owner), [owner]);
  const [watchlist, setWatchlist] = useState<ImportedWatchlist | undefined>(() => watchlists.load());
  useEffect(() => setWatchlist(watchlists.load()), [watchlists]);
  const [imported, setImported] = useState<ShownImport>();
  const [importReport, setImportReport] = useState<MatchReport>();
  const [importError, setImportError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const [backtestOpen, setBacktestOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [backtestRun, setBacktestRun] = useState<{ readonly result: BacktestResponse; readonly index: number }>();
  /** The saved theme, kept as it is until the chart has themes (M2-12). */
  const theme = useRef<ChartPreferencesDto['theme']>(undefined);
  /** What was last saved or loaded, so it is not saved again. */
  const lastSaved = useRef<string | undefined>(undefined);
  /** The saved layout as loaded: an embedded chart (one chart) saves it back unchanged. */
  const loadedLayout = useRef<ChartPreferencesDto['layout']>(undefined);
  const shown = useMemo<readonly ShownIndicator[]>(() => Object.values(applied).map((a) => ({ id: a.indicatorId, settings: a.settings })), [applied]);

  useEffect(() => {
    let current = true;
    // Without the list the chart still works, just with no indicator picker.
    client.indicators().then(
      ({ indicators: list }) => current && setIndicators(list),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [client]);

  useEffect(() => {
    let current = true;
    // Both at once, so preferences never delay the chart; without them it opens on the defaults.
    const saved = client.preferences().catch((): ChartPreferencesDto => ({}));
    Promise.all([client.instruments(), saved]).then(
      ([{ instruments: list }, preferences]) => {
        if (!current) return;
        setInstruments(list);
        theme.current = preferences.theme;
        loadedLayout.current = preferences.layout;
        setLogScale(preferences.logScale === true);
        const start = startingLayout(list, preferences, embed?.requested);
        if (start !== undefined) {
          // An embedded chart shows one chart, whatever was saved.
          const opened = compact ? changeKind(start, 'single') : start;
          lastSaved.current = JSON.stringify(savedOf(opened, theme.current, compact, loadedLayout.current, preferences.logScale === true));
          setLayout(opened);
        }
      },
      (error: unknown) => current && setFailure(error instanceof Error ? error.message : 'could not reach the server'),
    );
    return () => {
      current = false;
    };
  }, [client, embed]);

  // Each new choice is saved once the trader pauses; a failed save never stops the chart.
  useEffect(() => {
    if (layout === undefined) return undefined;
    const body = savedOf(layout, theme.current, compact, loadedLayout.current, logScale);
    const text = JSON.stringify(body);
    if (lastSaved.current === text) return undefined;
    const timer = setTimeout(() => {
      lastSaved.current = text;
      client.savePreferences(body).catch((error: unknown) => console.warn(`preferences not saved: ${error instanceof Error ? error.message : String(error)}`));
    }, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [client, layout, compact, logScale]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target)) return;
      if (event.key === 'Escape' && drawings.get().tool !== undefined) {
        drawings.cancel();
        event.preventDefault();
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && drawings.removeSelected()) {
        event.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawings]);

  // Another instrument or timeframe in a pane: its badge waits for its data.
  const shownKeys = useRef<readonly string[]>([]);
  useEffect(() => {
    layout?.panes.forEach((pane, i) => {
      const key = `${pane.symbol}/${pane.timeframe}`;
      if (shownKeys.current[i] === key) return;
      shownKeys.current = Object.assign([...shownKeys.current], { [i]: key });
      trackers[i]?.reset();
    });
  }, [trackers, layout]);

  const instrument = instruments?.find((i) => i.symbol === symbol);

  /** The active pane shows this instrument (with this timeframe, if the instrument has it); with the link on, every pane's instrument changes. */
  /** Each pane's chart, for the image export (UI-14). */
  const charts = useRef<(Chart | undefined)[]>([]);
  const [exportError, setExportError] = useState<string>();
  const exportImage = () => {
    const chart = charts.current[layout?.active ?? 0];
    const pane = layout?.panes[layout.active];
    if (chart === undefined || pane === undefined) return;
    const now = new Date();
    setExportError(undefined);
    chartPng(chart, exportCaption(pane.symbol, pane.timeframe, now), window.devicePixelRatio || 1).then(
      (blob) => download(blob, exportFileName(pane.symbol, pane.timeframe, now)),
      (error: unknown) => setExportError(error instanceof Error ? error.message : 'the image could not be made'),
    );
  };

  const showOnActive = (chosen: InstrumentInfo, wanted?: Timeframe) =>
    setLayout((l) => {
      if (l === undefined) return l;
      const moved = setInstrument(l, l.active, chosen);
      return wanted !== undefined && chosen.included.includes(wanted) ? setPaneTimeframe(moved, l.active, wanted) : moved;
    });

  const chooseInstrument = (next: string) => {
    const chosen = instruments?.find((i) => i.symbol === next);
    if (chosen !== undefined) showOnActive(chosen);
  };

  const chooseLayout = (kind: LayoutKind) => setLayout((l) => (l === undefined ? l : changeKind(l, kind)));

  const importFile = async (file: File) => {
    setImportError(undefined);
    if (file.size > MAX_IMPORT_BYTES) {
      setImportError(`${file.name} is larger than ${MAX_IMPORT_BYTES / 1024 / 1024} MB.`);
      return;
    }
    const result = parseTradingViewFile(await file.text(), file.name);
    if (!result.ok) {
      setImportError(`${file.name}: ${result.message}`);
      return;
    }
    const value = result.value;
    if (value.kind === 'watchlist') {
      watchlists.save(value);
      setWatchlist(value);
      return;
    }
    const target = matchInstrument(value.symbol, (instruments ?? []).map((i) => i.symbol));
    const info = instruments?.find((i) => i.symbol === target);
    if (info === undefined) {
      setImportError(`${file.name}: ${value.symbol === undefined ? 'the file name does not say which instrument it is' : `${value.symbol} is not available here`}, so it cannot be compared.`);
      return;
    }
    setImported({ data: value, instrument: info.symbol, timeframe: value.timeframe });
    if (info.included.length > 0) showOnActive(info, value.timeframe);
  };

  /** A trade was clicked in the backtest panel: show its instrument and timeframe on the chart, with the trade marked. */
  const markTrade = (result: BacktestResponse | undefined, index: number | undefined) => {
    if (result === undefined || index === undefined) {
      setBacktestRun(undefined);
      return;
    }
    const info = instruments?.find((i) => i.symbol === result.instrument);
    if (info !== undefined && info.included.length > 0) showOnActive(info, result.timeframe as Timeframe);
    setBacktestRun({ result, index });
  };

  const openIndicator = (id: string) => setEditing(applied[id]?.dialog ?? indicators.find((i) => i.id === id)?.dialog);

  const applySettings = async (dialog: IndicatorSettingsDialog, settings: Record<string, unknown>) => {
    const outcome = await client.checkSettings(dialog.indicatorId, settings);
    if (!outcome.ok) return outcome.fields;
    setApplied({ ...applied, [dialog.indicatorId]: outcome.accepted });
    setEditing(undefined);
    return undefined;
  };

  const removeIndicator = (id: string) => setApplied(Object.fromEntries(Object.entries(applied).filter(([key]) => key !== id)));

  const indicatorError = (id: string, message: string | undefined) =>
    setIndicatorErrors((errors) => {
      if (errors[id] === message) return errors;
      const rest = Object.fromEntries(Object.entries(errors).filter(([key]) => key !== id));
      return message === undefined ? rest : { ...rest, [id]: message };
    });

  if (failure !== undefined) return <p className="message" role="alert">{failure}</p>;
  if (instruments === undefined) return <p className="message">Loading…</p>;
  if (layout === undefined || instrument === undefined || timeframe === undefined) return <p className="message">No instrument is available on your plan.</p>;

  return (
    <div className={compact ? 'app embed' : 'app'} data-embed={compact}>
      <Toolbar
        instruments={instruments}
        instrument={instrument}
        timeframe={timeframe}
        onInstrument={chooseInstrument}
        onTimeframe={(tf) => setLayout((l) => (l === undefined ? l : setPaneTimeframe(l, l.active, tf)))}
        indicators={indicators}
        onIndicator={openIndicator}
        session={session}
        {...(compact
          ? {}
          : {
              layout,
              onLayout: chooseLayout,
              onLinkInstrument: (on: boolean) => setLayout((l) => (l === undefined ? l : setLinkInstrument(l, on, instruments))),
              onLinkCrosshair: (on: boolean) => {
                setCrosshair(undefined);
                setLayout((l) => (l === undefined ? l : setLinkCrosshair(l, on)));
              },
              onExport: exportImage,
              logScale,
              onLogScale: setLogScale,
              chartType,
              onChartType: (type: ChartType) => {
                chartTypes.save(type);
                setChartType(type);
              },
            })}
        {...(compact ? {} : { onImport: () => fileInput.current?.click(), onBacktest: () => setBacktestOpen((open) => !open), backtestOpen, onFeatures: () => setFeaturesOpen(true) })}
      />
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".csv,.txt,text/csv,text/plain"
        data-testid="import-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file !== undefined) void importFile(file);
        }}
      />
      {(imported !== undefined || importError !== undefined) && (
        <div className="import-bar" data-testid="import-bar">
          {importError !== undefined && (
            <span className="error" role="alert" data-testid="import-error">
              {importError}
              <button type="button" className="remove" aria-label="Dismiss" onClick={() => setImportError(undefined)}>
                ×
              </button>
            </span>
          )}
          {imported !== undefined && (
            <span className="chip" data-testid="import-chip">
              <span className="swatch" aria-hidden="true" />
              <strong>TradingView</strong> {imported.instrument} {imported.timeframe ?? '(timeframe unknown)'}
              {' · '}
              {imported.instrument === instrument.symbol && imported.timeframe === timeframe ? (
                <span data-testid="import-report">{chartType === 'heikin-ashi' ? 'switch to candles to compare bars' : reportText(importReport, instrument.pricePrecision)}</span>
              ) : imported.timeframe !== undefined && instruments.find((i) => i.symbol === imported.instrument)?.included.includes(imported.timeframe) ? (
                <button
                  type="button"
                  className="link"
                  data-testid="import-goto"
                  onClick={() => {
                    const target = instruments.find((i) => i.symbol === imported.instrument);
                    if (target !== undefined) showOnActive(target, imported.timeframe);
                  }}
                >
                  Show on {imported.instrument} {imported.timeframe}
                </button>
              ) : (
                <span>{imported.timeframe === undefined ? 'its timeframe could not be read' : `${imported.timeframe} is not on your plan`}</span>
              )}
              <button type="button" className="remove" aria-label="Remove import" data-testid="import-remove" onClick={() => setImported(undefined)}>
                ×
              </button>
            </span>
          )}
        </div>
      )}
      {shown.length > 0 && (
        <div className="indicator-bar" data-testid="indicator-bar">
          {Object.values(applied).map((a) => {
            const name = indicators.find((i) => i.id === a.indicatorId)?.name ?? a.indicatorId;
            const numbers = Object.values(a.settings).filter((v) => typeof v === 'number');
            const failed = indicatorErrors[a.indicatorId];
            return (
              <span key={a.indicatorId} className="chip" data-testid={`indicator-chip-${a.indicatorId}`} data-failed={failed !== undefined}>
                <button type="button" className="link" title="Change settings" data-testid={`edit-indicator-${a.indicatorId}`} onClick={() => setEditing(a.dialog)}>
                  {name}
                  {numbers.length > 0 && ` (${numbers.join(', ')})`}
                </button>
                {failed !== undefined && <span role="alert"> {failed}</span>}
                <button type="button" className="remove" aria-label={`Remove ${name}`} data-testid={`remove-indicator-${a.indicatorId}`} onClick={() => removeIndicator(a.indicatorId)}>
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
      {!compact && featuresOpen && <FeaturesDialog onClose={() => setFeaturesOpen(false)} />}
      <div className="workspace">
        {!compact && <DrawingPanel layer={drawings} />}
        <div className={`panes ${layout.kind}`} data-testid="panes" data-layout={layout.kind}>
          {layout.panes.map((pane, i) => {
            const info = instruments.find((x) => x.symbol === pane.symbol);
            if (info === undefined) return null;
            const isActive = i === layout.active;
            return (
              <div key={i} className="pane" data-testid={`pane-${i}`} data-active={isActive} onMouseDownCapture={() => setLayout((l) => (l === undefined ? l : activate(l, i)))}>
                {layout.kind !== 'single' && (
                  <div className="pane-header" data-testid={`pane-title-${i}`}>
                    {pane.symbol} · {pane.timeframe}
                  </div>
                )}
                <ChartView
                  client={client}
                  live={live}
                  instrument={info}
                  timeframe={pane.timeframe}
                  index={i}
                  active={isActive}
                  onStatus={(st) => setStatuses((all) => Object.assign([...all], { [i]: st }))}
                  indicators={shown}
                  onIndicatorError={indicatorError}
                  drawings={layers[i]}
                  onActivity={(event) => trackers[i]?.seen(event)}
                  imported={isActive ? imported : undefined}
                  onImportReport={isActive ? setImportReport : undefined}
                  chartType={chartType}
                  onChart={(c) => (charts.current[i] = c)}
                  logScale={logScale}
                  trade={
                    isActive && backtestRun !== undefined && backtestRun.result.instrument === pane.symbol && backtestRun.result.timeframe === pane.timeframe
                      ? backtestRun.result.trades[backtestRun.index]
                      : undefined
                  }
                  onCrosshair={layout.linkCrosshair ? (at) => setCrosshair(at === undefined ? undefined : { pane: i, at }) : undefined}
                  linkedCrosshair={layout.linkCrosshair && crosshair !== undefined && crosshair.pane !== i ? crosshair.at : undefined}
                />
              </div>
            );
          })}
        </div>
        {!compact && backtestOpen && (
          <BacktestPanel
            client={client}
            instruments={instruments}
            indicators={indicators}
            applied={applied}
            symbol={instrument.symbol}
            timeframe={timeframe}
            now={Math.floor(Date.now() / 1000)}
            onTrade={markTrade}
            selected={backtestRun?.index}
            onClose={() => {
              setBacktestOpen(false);
              setBacktestRun(undefined);
            }}
          />
        )}
        {!compact && watchlist !== undefined && (
          <WatchlistPanel
            watchlist={watchlist}
            available={instruments.filter((i) => i.included.length > 0).map((i) => i.symbol)}
            current={instrument.symbol}
            onPick={chooseInstrument}
            onRemove={() => {
              watchlists.save(undefined);
              setWatchlist(undefined);
            }}
          />
        )}
      </div>
      <div className="status" data-testid="status" data-connection={state} data-series={status.state}>
        <FreshnessBadge tracker={freshness} connection={state} timeframe={timeframe} />
        {drawing.tool !== undefined && <span data-testid="drawing-hint">{hintFor(drawing.tool)}</span>}
        {exportError !== undefined && (
          <span role="alert" data-testid="export-error">
            {exportError}
          </span>
        )}
        {status.state === 'loading' && <span>Loading bars…</span>}
        {status.state === 'error' && (
          <span role="alert">
            {status.message}
            {status.upgradeUrl !== undefined && (
              <>
                {' '}
                <a href={status.upgradeUrl}>Upgrade</a>
              </>
            )}
          </span>
        )}
      </div>
      {editing !== undefined && (
        <SettingsDialog
          key={editing.indicatorId}
          dialog={editing}
          onApply={(settings) => applySettings(editing, settings)}
          onClose={() => setEditing(undefined)}
        />
      )}
      {note !== undefined && (
        <NoteDialog
          key={note.id}
          text={note.text}
          isNew={note.isNew}
          kind={note.kind}
          onSave={(text) => {
            layers[note.pane]?.setNoteText(note.id, text);
            setNote(undefined);
          }}
          onCancel={() => {
            if (note.isNew) layers[note.pane]?.setNoteText(note.id, '');
            setNote(undefined);
          }}
        />
      )}
      <output hidden data-testid="applied-settings">
        {JSON.stringify(Object.fromEntries(Object.entries(applied).map(([id, a]) => [id, a.settings])))}
      </output>
    </div>
  );
}
