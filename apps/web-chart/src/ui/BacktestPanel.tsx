// The backtest dashboard (UI-06): a panel beside the chart, opened from the
// toolbar. The trader picks an instrument, timeframe, dates, an indicator and
// the simulation's settings; the server runs the shared backtest engine on the
// bars the plan allows; the panel shows the totals, the equity and drawdown
// curves and every trade. Clicking a trade marks it on the chart. Runs are not
// saved. If the chosen indicator is on the chart, its settings are used.

import type { BacktestResponse, IndicatorsResponse, InstrumentInfo, SettingsAccepted } from '@aia/client-contract';
import type { Timeframe } from '@aia/shared-kernel';
import { useMemo, useState } from 'react';

import { defaultForm, toRequest } from '../backtest/backtest-form.js';
import type { BacktestForm } from '../backtest/backtest-form.js';
import { curvePaths } from '../backtest/equity-chart.js';
import type { PlatformClient } from '../data/platform-client.js';
import { ApiError } from '../data/platform-client.js';

export interface BacktestPanelProps {
  readonly client: PlatformClient;
  readonly instruments: readonly InstrumentInfo[];
  readonly indicators: IndicatorsResponse['indicators'];
  /** Indicators on the chart, with their accepted settings. */
  readonly applied: Readonly<Record<string, SettingsAccepted>>;
  /** The chart's instrument and timeframe: where the form starts. */
  readonly symbol: string;
  readonly timeframe: Timeframe;
  /** Now, in UTC seconds. */
  readonly now: number;
  /** A trade was clicked (or cleared with undefined): the app marks it on the chart. */
  readonly onTrade: (result: BacktestResponse | undefined, index: number | undefined) => void;
  readonly selected: number | undefined;
  readonly onClose: () => void;
}

const WIDTH = 600;
const EQUITY_HEIGHT = 140;
const DRAWDOWN_HEIGHT = 50;
/** Rows shown; a long run lists its newest trades. */
const MAX_ROWS = 1_000;

const utc = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ');

function money(value: number, digits = 2): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function BacktestPanel({ client, instruments, indicators, applied, symbol, timeframe, now, onTrade, selected, onClose }: BacktestPanelProps) {
  const [form, setForm] = useState<BacktestForm>(() => defaultForm(symbol, timeframe, indicators[0]?.id ?? '', now));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<BacktestResponse>();

  const available = instruments.filter((i) => i.included.length > 0);
  const chosen = available.find((i) => i.symbol === form.symbol) ?? available[0];
  const timeframes = chosen?.included ?? [];
  const set = <K extends keyof BacktestForm>(key: K, value: BacktestForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const paths = useMemo(() => (result === undefined ? undefined : curvePaths(result.equity, WIDTH, EQUITY_HEIGHT, DRAWDOWN_HEIGHT)), [result]);

  const run = async () => {
    setError(undefined);
    const made = toRequest(form, applied[form.indicator]?.settings);
    if (!made.ok) {
      setError(made.message);
      return;
    }
    setRunning(true);
    onTrade(undefined, undefined);
    try {
      const outcome = await client.backtest(made.request);
      setResult(outcome);
    } catch (failure) {
      setResult(undefined);
      setError(failure instanceof ApiError || failure instanceof Error ? failure.message : 'the run failed');
    } finally {
      setRunning(false);
    }
  };

  const rows = result === undefined ? [] : result.trades.map((trade, index) => ({ trade, index })).slice(-MAX_ROWS);

  return (
    <aside className="backtest-panel" data-testid="backtest-panel" aria-label="Backtest">
      <header>
        <h2>Backtest</h2>
        <button type="button" className="remove" aria-label="Close backtest" data-testid="backtest-close" onClick={onClose}>
          ×
        </button>
      </header>

      {indicators.length === 0 ? (
        <p className="message">No indicator is available to test.</p>
      ) : (
        <form
          className="backtest-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <label>
            Instrument
            <select data-testid="bt-instrument" value={chosen?.symbol ?? ''} onChange={(e) => setForm((f) => ({ ...f, symbol: e.target.value, timeframe: available.find((i) => i.symbol === e.target.value)?.included[0] ?? f.timeframe }))}>
              {available.map((i) => (
                <option key={i.symbol} value={i.symbol}>
                  {i.symbol}
                </option>
              ))}
            </select>
          </label>
          <label>
            Timeframe
            <select data-testid="bt-timeframe" value={form.timeframe} onChange={(e) => set('timeframe', e.target.value as Timeframe)}>
              {timeframes.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input type="date" data-testid="bt-from" value={form.from} onChange={(e) => set('from', e.target.value)} />
          </label>
          <label>
            To
            <input type="date" data-testid="bt-to" value={form.to} onChange={(e) => set('to', e.target.value)} />
          </label>
          <label>
            Indicator
            <select data-testid="bt-indicator" value={form.indicator} onChange={(e) => set('indicator', e.target.value)}>
              {indicators.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                  {applied[i.id] === undefined ? '' : ' (chart settings)'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Starting capital
            <input data-testid="bt-capital" inputMode="decimal" value={form.capital} onChange={(e) => set('capital', e.target.value)} />
          </label>
          <label>
            Trade size
            <span className="pair">
              <select data-testid="bt-sizing" value={form.sizingKind} onChange={(e) => set('sizingKind', e.target.value as BacktestForm['sizingKind'])}>
                <option value="percentOfEquity">% of equity</option>
                <option value="fixed">Units</option>
              </select>
              <input data-testid="bt-size" inputMode="decimal" value={form.sizingValue} onChange={(e) => set('sizingValue', e.target.value)} />
            </span>
          </label>
          <label>
            Commission %
            <input data-testid="bt-commission" inputMode="decimal" value={form.commission} onChange={(e) => set('commission', e.target.value)} />
          </label>
          <label>
            Trade
            <select data-testid="bt-directions" value={form.directions} onChange={(e) => set('directions', e.target.value as BacktestForm['directions'])}>
              <option value="both">Long and short</option>
              <option value="long">Long only</option>
              <option value="short">Short only</option>
            </select>
          </label>
          <button type="submit" data-testid="bt-run" disabled={running}>
            {running ? 'Running…' : 'Run'}
          </button>
        </form>
      )}

      {error !== undefined && (
        <p className="error" role="alert" data-testid="bt-error">
          {error}
        </p>
      )}

      {result !== undefined && paths !== undefined && (
        <section className="backtest-result" data-testid="bt-result" aria-label="Backtest result">
          <p className="muted" data-testid="bt-summary">
            {result.name} on {result.instrument} {result.timeframe}, {utc(result.from)} to {utc(result.to)} UTC, {result.bars.toLocaleString('en-US')} bars
          </p>
          <dl className="totals">
            <div><dt>Net profit</dt><dd data-testid="bt-net">{money(result.totals.netProfit)}</dd></div>
            <div><dt>Return</dt><dd data-testid="bt-roi">{money(result.totals.roi)}%</dd></div>
            <div><dt>Trades</dt><dd data-testid="bt-trades">{result.totals.closedTrades}</dd></div>
            <div><dt>Win rate</dt><dd>{money(result.totals.winRate)}%</dd></div>
            <div><dt>Profit factor</dt><dd>{result.totals.profitFactor === null ? '—' : money(result.totals.profitFactor, 3)}</dd></div>
            <div><dt>Avg trade</dt><dd>{money(result.totals.averageTrade)}</dd></div>
            <div><dt>Max drawdown</dt><dd data-testid="bt-drawdown">{money(result.maxDrawdown)} ({money(result.maxDrawdownPercent)}%)</dd></div>
            <div><dt>Final equity</dt><dd data-testid="bt-final">{money(result.finalEquity)}</dd></div>
          </dl>
          {result.open !== undefined && (
            <p className="muted" data-testid="bt-open">
              Open {result.open.side} since {utc(result.open.entryTime)} at {money(result.open.entryPrice)}: {money(result.open.openProfit)} so far (not in the totals).
            </p>
          )}
          <svg className="curves" viewBox={`0 0 ${WIDTH} ${EQUITY_HEIGHT + DRAWDOWN_HEIGHT + 12}`} role="img" aria-label={`Equity from ${money(paths.min)} to ${money(paths.max)}, deepest drawdown ${money(paths.deepest)}`} data-testid="bt-curves">
            <path d={paths.equity} fill="none" stroke="#2563eb" strokeWidth="1.5" />
            <g transform={`translate(0 ${EQUITY_HEIGHT + 12})`}>
              <path d={paths.drawdown} fill="#fecaca" stroke="#dc2626" strokeWidth="1" />
            </g>
          </svg>
          {result.trades.length === 0 ? (
            <p className="muted">The indicator made no trades in this range.</p>
          ) : (
            <div className="trades" data-testid="bt-table">
              {result.trades.length > MAX_ROWS && <p className="muted">Showing the newest {MAX_ROWS.toLocaleString('en-US')} of {result.trades.length.toLocaleString('en-US')} trades.</p>}
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Side</th>
                    <th>Entry (UTC)</th>
                    <th>Entry</th>
                    <th>Exit</th>
                    <th>Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ trade, index }) => (
                    <tr key={index} data-selected={selected === index} data-testid={`trade-row-${index}`}>
                      <td>
                        <button type="button" className="link" title="Show on the chart" onClick={() => onTrade(result, selected === index ? undefined : index)}>
                          {index + 1}
                        </button>
                      </td>
                      <td>{trade.side}</td>
                      <td>{utc(trade.entryTime)}</td>
                      <td>{money(trade.entryPrice)}</td>
                      <td>{money(trade.exitPrice)}</td>
                      <td className={trade.profit >= 0 ? 'gain' : 'loss'}>{money(trade.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </aside>
  );
}
