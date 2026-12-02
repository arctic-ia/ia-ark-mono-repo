// UI-21: several charts in one view. Through the real browser and the e2e
// server: the layout control, each pane with its own instrument and timeframe,
// the toolbar following the active pane, the two links. (Saving the layout
// with the account is in sign-in.e2e.ts: preferences need the sign-in server.)

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
}

/** How many bars each pane's chart holds. */
const barCounts = (page: Page) => page.evaluate(() => [0, 1, 2, 3].map((i) => window.__aiaCharts?.[i]?.getDataList().length ?? -1));

test('one chart by default; four panes each load their own bars', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('layout')).toHaveValue('single');
  await expect(page.getByTestId('panes')).toHaveAttribute('data-layout', 'single');
  await expect(page.getByTestId('pane-title-0')).toHaveCount(0);
  await expect(page.getByTestId('link-instrument')).toHaveCount(0);

  await page.getByTestId('layout').selectOption('four');
  await expect(page.getByTestId('panes')).toHaveAttribute('data-layout', 'four');
  for (const i of [0, 1, 2, 3]) await expect(page.getByTestId(`pane-title-${i}`)).toHaveText('BTCUSD · 1m');
  await expect.poll(async () => (await barCounts(page)).every((n) => n > 0)).toBe(true);

  // Back to one chart: the first pane stays.
  await page.getByTestId('layout').selectOption('single');
  await expect(page.getByTestId('pane-1')).toHaveCount(0);
  await expect(page.getByTestId('pane-0')).toBeVisible();
});

test('each pane has its own instrument and timeframe, and the toolbar follows the active pane', async ({ page }) => {
  await open(page);
  await page.getByTestId('layout').selectOption('four');
  await expect(page.getByTestId('pane-0')).toHaveAttribute('data-active', 'true');

  // Pane 1: ETHUSD 5m. Pane 2: BTCUSD 1h. Pane 3: ETHUSD 15m.
  const choose = async (pane: number, symbol: string, tf: string) => {
    await page.getByTestId(`pane-title-${pane}`).click();
    await expect(page.getByTestId(`pane-${pane}`)).toHaveAttribute('data-active', 'true');
    await page.getByTestId('instrument').selectOption(symbol);
    await page.getByTestId(`tf-${tf}`).click();
  };
  await choose(1, 'ETHUSD', '5m');
  await choose(2, 'BTCUSD', '1h');
  await choose(3, 'ETHUSD', '15m');
  const titles = () => Promise.all([0, 1, 2, 3].map((i) => page.getByTestId(`pane-title-${i}`).textContent()));
  await expect.poll(titles).toEqual(['BTCUSD · 1m', 'ETHUSD · 5m', 'BTCUSD · 1h', 'ETHUSD · 15m']);
  await expect.poll(async () => (await barCounts(page)).every((n) => n > 0)).toBe(true);

  // Clicking a pane moves the toolbar to it.
  await page.getByTestId('pane-title-1').click();
  await expect(page.getByTestId('instrument')).toHaveValue('ETHUSD');
  await expect(page.getByTestId('tf-5m')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('pane-title-0').click();
  await expect(page.getByTestId('instrument')).toHaveValue('BTCUSD');
  await expect(page.getByTestId('tf-1m')).toHaveAttribute('aria-pressed', 'true');
});

test('with the instrument link on, one change moves every pane and each keeps its timeframe', async ({ page }) => {
  await open(page);
  await page.getByTestId('layout').selectOption('two-wide');
  await page.getByTestId('pane-title-1').click();
  await page.getByTestId('tf-1h').click();
  await page.getByTestId('link-instrument').check();
  await page.getByTestId('instrument').selectOption('ETHUSD');
  await expect(page.getByTestId('pane-title-0')).toHaveText('ETHUSD · 1m');
  await expect(page.getByTestId('pane-title-1')).toHaveText('ETHUSD · 1h');
});

test('with the crosshair link on, the other panes show a line at the same bar time', async ({ page }) => {
  await open(page);
  await page.getByTestId('layout').selectOption('two-wide');
  await expect.poll(async () => (await barCounts(page)).slice(0, 2).every((n) => n > 0)).toBe(true);
  const lines = (pane: number) => page.evaluate((i) => window.__aiaCharts?.[i]?.getOverlays({ groupId: 'aia-linked-crosshair' }).length ?? -1, pane);

  const box = await page.getByTestId('pane-0').boundingBox();
  if (box === null) throw new Error('no pane');
  // Off: nothing is shown in the other pane.
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  expect(await lines(1)).toBe(0);

  await page.getByTestId('link-crosshair').check();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect.poll(() => lines(1)).toBe(1);
  expect(await lines(0)).toBe(0);

  // The mouse leaves the chart: the line goes.
  await page.mouse.move(box.x + box.width * 0.5, 4);
  await expect.poll(() => lines(1)).toBe(0);
});
