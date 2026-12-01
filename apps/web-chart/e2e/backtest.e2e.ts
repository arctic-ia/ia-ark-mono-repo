// UI-06 (browser side): the backtest panel runs the indicator's entries on the
// server, shows the same totals the server answers with, and a clicked trade is
// marked on the chart. Through the real browser, the built chart and the
// platform's e2e server, whose test-only indicator `entriesDemo` draws a long
// marker on the first up bar after a down bar and a short on the reverse
// (entries-demo-indicator.ts); the real SMA lives in the private indicators repo.

import { expect, test } from '@playwright/test';

test('a backtest runs from the panel, matches the server\'s answer, and a clicked trade is marked on the chart', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');

  await page.getByTestId('backtest-open').click();
  await expect(page.getByTestId('backtest-panel')).toBeVisible();
  await page.getByTestId('bt-indicator').selectOption('entriesDemo');
  // The e2e server's clock stands at 2026-11-10 12:00 UTC, whatever the browser's says.
  await page.getByTestId('bt-from').fill('2026-11-05');
  await page.getByTestId('bt-to').fill('2026-11-09');
  await page.getByTestId('bt-capital').fill('10000');
  await page.getByTestId('bt-sizing').selectOption('fixed');
  await page.getByTestId('bt-size').fill('1');

  const sent = page.waitForRequest((r) => r.url().endsWith('/backtests') && r.method() === 'POST');
  await page.getByTestId('bt-run').click();
  const request = (await sent).postDataJSON() as Record<string, unknown>;
  await expect(page.getByTestId('bt-result')).toBeVisible();

  // The same request straight to the server: the panel shows exactly its totals.
  const direct = await page.request.post('/backtests', { data: request });
  expect(direct.status()).toBe(200);
  const answer = (await direct.json()) as {
    trades: unknown[];
    totals: { netProfit: number; roi: number };
    finalEquity: number;
    maxDrawdown: number;
  };
  expect(answer.trades.length).toBeGreaterThan(0);
  const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  await expect(page.getByTestId('bt-trades')).toHaveText(String(answer.trades.length));
  await expect(page.getByTestId('bt-net')).toHaveText(money(answer.totals.netProfit));
  await expect(page.getByTestId('bt-final')).toHaveText(money(answer.finalEquity));
  await expect(page.getByTestId('bt-drawdown')).toContainText(money(answer.maxDrawdown));
  await expect(page.getByTestId('bt-curves')).toBeVisible();

  // Nothing is marked until a trade is clicked; then its line and two labels are, and it is the selected row.
  const marks = () => page.evaluate(() => window.__aiaChart?.getOverlays({ groupId: 'aia-trade' }).length ?? 0);
  expect(await marks()).toBe(0);
  const last = answer.trades.length - 1;
  await page.getByTestId(`trade-row-${last}`).getByRole('button').click();
  await expect.poll(marks).toBe(3);
  await expect(page.getByTestId(`trade-row-${last}`)).toHaveAttribute('data-selected', 'true');

  // Clicking it again clears the marks.
  await page.getByTestId(`trade-row-${last}`).getByRole('button').click();
  await expect.poll(marks).toBe(0);
});

test('an indicator with nothing to trade is refused in words, and the panel closes', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await page.getByTestId('backtest-open').click();
  await page.getByTestId('bt-indicator').selectOption('settingsDemo');
  await page.getByTestId('bt-run').click();
  await expect(page.getByTestId('bt-error')).toContainText('no long or short markers');
  await expect(page.getByTestId('bt-result')).toHaveCount(0);

  await page.getByTestId('backtest-close').click();
  await expect(page.getByTestId('backtest-panel')).toHaveCount(0);
});
