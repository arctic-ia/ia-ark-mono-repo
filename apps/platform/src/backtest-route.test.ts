// UI-06 done-check (server side): POST /backtests runs the shared engine over an
// indicator's drawn entry markers, through the real Fastify server, plan check
// and bounds. Every expected number is worked out by hand from the bars below.

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { accessFromEnv } from '@aia/access';
import type { BacktestResponse } from '@aia/client-contract';
import { BTCUSD, ETHUSD, MemoryDataLayer } from '@aia/data';
import type { CookedBarsSource } from '@aia/data';
import { IndicatorEngine, IndicatorRegistry, MemoryIndicatorOutputCache } from '@aia/indicators';
import { HistoryQuery } from '@aia/serving';
import type { Bar, BarTime, Timeframe } from '@aia/shared-kernel';
import { barTime, price, volume } from '@aia/shared-kernel';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';

import { entriesDemo } from './entries-demo-indicator.js';
import { IndicatorBars } from './indicator-bars.js';
import { buildServer } from './server.js';
import { settingsDemo } from './settings-demo-indicator.js';

const T0 = 1_762_790_400;
const HOUR = 3_600;
const PASSWORD = 'correct horse battery';

const PLANS = join(mkdtempSync(join(tmpdir(), 'aia-backtest-')), 'plans.json');
writeFileSync(
  PLANS,
  JSON.stringify({
    upgradeUrl: 'https://example.com/upgrade',
    defaultPlan: 'free',
    plans: [{ id: 'free', name: 'Free', instruments: ['BTCUSD'], timeframes: ['1h'] }],
    assignments: {},
  }),
);

// open -> close in dollars; the last bar is still forming at NOW and is never traded.
const MOVES: [number, number][] = [
  [100, 99], [99, 98], [98, 101], [101, 103], [103, 102], [102, 100], [100, 104], [104, 105], [105, 103], [103, 102], [102, 106], [106, 107],
];
const BARS: Bar[] = MOVES.map(([o, c], i) => {
  const cents = (d: number) => price(Math.round(d * 100));
  return { time: barTime(T0 + i * HOUR), open: cents(o), high: cents(Math.max(o, c) + 0.5), low: cents(Math.min(o, c) - 0.5), close: cents(c), volume: volume(1) };
});
const NOW = barTime(T0 + 11 * HOUR + 600);
const LAST_CLOSED = T0 + 10 * HOUR;

const store: CookedBarsSource = {
  getRange: (_symbol: string, tf: Timeframe, from: BarTime, until: BarTime) =>
    Promise.resolve(tf === '1h' ? BARS.filter((b) => b.time >= from && b.time <= until) : []),
};

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(): Promise<FastifyInstance> {
  const data = new MemoryDataLayer({ instruments: [BTCUSD, ETHUSD], cooked: store, earliest: barTime(T0) });
  const registry = new IndicatorRegistry([entriesDemo, settingsDemo]);
  const bars = new IndicatorBars({ data, now: () => NOW });
  const engine = new IndicatorEngine({ registry, bars, cache: new MemoryIndicatorOutputCache() });
  app = await buildServer({
    history: new HistoryQuery({ data }),
    access: accessFromEnv({ AIA_PLANS: PLANS }),
    catalog: data,
    indicators: registry,
    indicatorRunner: {
      drawn: (r) => engine.drawn(r),
      forming: (i, t) => bars.forming(i, t),
      range: (i, t, from, to) => bars.closedRange(i, t, from, to),
    },
    now: () => NOW,
  });
  return app;
}

const tokens = new WeakMap<FastifyInstance, { authorization: string }>();

/** Signs the one test user up the first time an app is used, then reuses the session. */
async function token(a: FastifyInstance): Promise<{ authorization: string }> {
  const known = tokens.get(a);
  if (known !== undefined) return known;
  const res = await a.inject({ method: 'POST', url: '/auth/sign-up', payload: { email: 'user@example.com', password: PASSWORD } });
  const headers = { authorization: `Bearer ${(res.json() as { token: string }).token}` };
  tokens.set(a, headers);
  return headers;
}

const body = (extra: Record<string, unknown> = {}) => ({
  instrument: 'BTCUSD',
  timeframe: '1h',
  from: T0,
  to: T0 + 11 * HOUR,
  indicator: 'entriesDemo',
  backtest: { initialCapital: 1_000, sizing: { kind: 'fixed', quantity: 1 } },
  ...extra,
});

async function run(a: FastifyInstance, payload: unknown) {
  return a.inject({ method: 'POST', url: '/backtests', headers: await token(a), payload: payload as object });
}

describe('POST /backtests', () => {
  it('runs the engine on the indicator\'s markers: trades, totals, open position and equity worked by hand', async () => {
    const a = await start();
    const res = await run(a, body());
    expect(res.statusCode).toBe(200);
    const out = res.json() as BacktestResponse;

    // Long at bar 2 fills at bar 3's open (101); short at 4 fills at 102 (long out +1); long at 6 fills at 104 (short out -2);
    // short at 8 fills at 103 (long out -1); long at 10 is still waiting for bar 11, which is forming and never traded.
    expect(out.trades.map((t) => [t.side, t.entryPrice, t.exitPrice, t.profit, t.exitReason])).toEqual([
      ['long', 101, 102, 1, 'reverse'],
      ['short', 102, 104, -2, 'reverse'],
      ['long', 104, 103, -1, 'reverse'],
    ]);
    expect(out.totals).toMatchObject({ closedTrades: 3, winningTrades: 1, losingTrades: 2, grossProfit: 1, grossLoss: 3, netProfit: -2, winRate: 33.33 });
    // The open short from 103, marked at bar 10's close of 106.
    expect(out.open).toMatchObject({ side: 'short', entryPrice: 103, openProfit: -3 });
    expect(out.bars).toBe(11);
    expect([out.from, out.to]).toEqual([T0, LAST_CLOSED]);
    // Equity 1,000 flat, up to a peak of 1,003 at bar 5, down to 995 at bar 10.
    expect(out.equity.map((p) => p.equity)).toEqual([1_000, 1_000, 1_000, 1_002, 1_001, 1_003, 999, 1_000, 998, 999, 995]);
    expect(out.finalEquity).toBe(995);
    expect(out.maxDrawdown).toBe(8);
    expect(out.maxDrawdownPercent).toBe(0.8);
    expect(out.indicatorId).toBe('entriesDemo');
    expect(out.backtest).toMatchObject({ initialCapital: 1_000, commissionPercent: 0, directions: 'both' });
  });

  it('with long only, a short marker just closes the position', async () => {
    const a = await start();
    const out = (await run(a, body({ backtest: { initialCapital: 1_000, sizing: { kind: 'fixed', quantity: 1 }, directions: 'long' } }))).json() as BacktestResponse;
    expect(out.trades.map((t) => [t.side, t.entryPrice, t.exitPrice, t.profit, t.exitReason])).toEqual([
      ['long', 101, 102, 1, 'signal'],
      ['long', 104, 103, -1, 'signal'],
    ]);
    expect(out.totals.netProfit).toBe(0);
    expect(out.open).toBeUndefined();
  });

  it('charges commission on each fill', async () => {
    const a = await start();
    const out = (await run(a, body({ backtest: { initialCapital: 1_000, sizing: { kind: 'fixed', quantity: 1 }, commissionPercent: 1 } }))).json() as BacktestResponse;
    // The first trade: entry 101 and exit 102 at 1%: 1.01 + 1.02 = 2.03; profit 1 - 2.03.
    expect(out.trades[0]).toMatchObject({ commission: 2.03, profit: -1.03 });
  });

  it('refuses what the plan does not include, as /bars does', async () => {
    const a = await start();
    const res = await run(a, body({ instrument: 'ETHUSD' }));
    expect(res.statusCode).toBe(403);
    expect((res.json() as { error: { code: string; upgradeUrl?: string } }).error).toMatchObject({ code: 'forbidden', upgradeUrl: 'https://example.com/upgrade' });
  });

  it('refuses an indicator that draws no entries, a range too large, and an empty range', async () => {
    const a = await start();
    const none = await run(a, body({ indicator: 'settingsDemo' }));
    expect(none.statusCode).toBe(422);
    expect((none.json() as { error: { code: string } }).error.code).toBe('no_entries');

    const big = await run(a, body({ from: 1_000_000, to: T0 }));
    expect(big.statusCode).toBe(422);
    expect((big.json() as { error: { code: string } }).error.code).toBe('range_too_large');

    const empty = await run(a, body({ from: T0 + 100 * HOUR, to: T0 + 120 * HOUR }));
    expect(empty.statusCode).toBe(422);
    expect((empty.json() as { error: { code: string } }).error.code).toBe('no_bars');
  });

  it('refuses a bad body with the reason, an unknown indicator, and a caller who is not signed in', async () => {
    const a = await start();
    const cases: [unknown, number, string][] = [
      [{ ...body(), extra: 1 }, 400, 'unknown field'],
      [body({ from: T0 + 5, to: T0 }), 400, 'earlier'],
      [body({ backtest: { sizing: { kind: 'percentOfEquity', percent: 150 } } }), 400, 'percent'],
      [body({ backtest: { commissionPercent: 100 } }), 400, 'commissionPercent'],
      [body({ backtest: { directions: 'sideways' } }), 400, 'directions'],
      [body({ indicator: 'nope' }), 404, 'no indicator'],
      [body({ instrument: 'NOPE' }), 404, 'unknown instrument'],
    ];
    for (const [payload, status, text] of cases) {
      const res = await run(a, payload);
      expect([res.statusCode, (res.json() as { error: { message: string } }).error.message]).toEqual([status, expect.stringContaining(text)]);
    }
    expect((await a.inject({ method: 'POST', url: '/backtests', payload: body() })).statusCode).toBe(401);
  });

  it('sends nothing but drawn results: no indicator state, no bars', async () => {
    const a = await start();
    const text = (await run(a, body())).body;
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual([
      'backtest', 'bars', 'equity', 'finalEquity', 'from', 'indicatorId', 'instrument', 'maxDrawdown', 'maxDrawdownPercent', 'name', 'open', 'settings', 'timeframe', 'to', 'totals', 'trades',
    ]);
  });
});
