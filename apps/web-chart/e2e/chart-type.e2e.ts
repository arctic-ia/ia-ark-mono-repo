// UI-11: the chart type. Heikin Ashi bars are computed in the browser from the
// bars the chart already has (nothing new is asked of the server), the choice
// survives a reload, and switching back gives the raw bars again.

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** How far the chart's bars are from the Heikin Ashi rule: each open is the middle of the previous bar's open and close. */
function heikinAshiGap(page: Page): Promise<{ bars: number; gap: number; covers: boolean }> {
  return page.evaluate(() => {
    const bars = window.__aiaChart?.getDataList() ?? [];
    let gap = 0;
    let covers = true;
    for (let i = 1; i < bars.length; i++) {
      const prev = bars[i - 1];
      const bar = bars[i];
      if (prev === undefined || bar === undefined) continue;
      gap = Math.max(gap, Math.abs(bar.open - (prev.open + prev.close) / 2));
      covers = covers && bar.high >= Math.max(bar.open, bar.close) - 1e-9 && bar.low <= Math.min(bar.open, bar.close) + 1e-9;
    }
    return { bars: bars.length, gap, covers };
  });
}

const candleType = (page: Page) => page.evaluate(() => window.__aiaChart?.getStyles().candle.type);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
});

test('Heikin Ashi bars are computed from the chart\'s bars, survive a reload, and candles bring the raw bars back', async ({ page }) => {
  await expect(page.getByTestId('chart-type')).toHaveValue('candles');
  const raw = await heikinAshiGap(page);
  expect(raw.bars).toBeGreaterThan(50);
  // Raw bars do not follow the rule (their open is the previous close, not the middle of its open and close).
  expect(raw.gap).toBeGreaterThan(0.001);

  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByTestId('chart-type').selectOption('heikin-ashi');
  await expect.poll(async () => (await heikinAshiGap(page)).gap).toBeLessThan(1e-6);
  const shown = await heikinAshiGap(page);
  expect(shown.bars).toBe(raw.bars);
  expect(shown.covers).toBe(true);
  expect(await candleType(page)).toBe('candle_solid');
  // Nothing was asked of the server to do it.
  expect(requests.filter((u) => u.includes('/history'))).toEqual([]);

  await page.reload();
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await expect(page.getByTestId('chart-type')).toHaveValue('heikin-ashi');
  await expect.poll(async () => (await heikinAshiGap(page)).gap).toBeLessThan(1e-6);

  await page.getByTestId('chart-type').selectOption('candles');
  await expect.poll(async () => (await heikinAshiGap(page)).gap).toBeGreaterThan(0.001);
});

test('Line draws the closes as a line, and stays through a reload', async ({ page }) => {
  await page.getByTestId('chart-type').selectOption('line');
  await expect.poll(() => candleType(page)).toBe('area');
  await page.reload();
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await expect(page.getByTestId('chart-type')).toHaveValue('line');
  await expect.poll(() => candleType(page)).toBe('area');
  await page.getByTestId('chart-type').selectOption('candles');
  await expect.poll(() => candleType(page)).toBe('candle_solid');
});

test('Heikin Ashi stays on through a timeframe change', async ({ page }) => {
  await page.getByTestId('chart-type').selectOption('heikin-ashi');
  await page.getByTestId('tf-1h').click();
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await expect.poll(async () => (await heikinAshiGap(page)).gap).toBeLessThan(1e-6);
});
