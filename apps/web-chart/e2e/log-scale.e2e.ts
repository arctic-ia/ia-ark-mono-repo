// UI-12: the price axis can be logarithmic. Here, in the plain project: the
// toggle switches every chart's axis. That the choice is saved with the account
// and survives a reload is in sign-in.e2e.ts (preferences need the sign-in server).

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** The names of the price axes of the charts on screen. */
const axes = (page: Page) =>
  page.evaluate(() => (window.__aiaCharts ?? []).map((c) => c?.getYAxes({ paneId: 'candle_pane' })[0]?.name));

test('the Log button switches the price axis of every chart and back', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await expect(page.getByTestId('log-scale')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => axes(page)).toEqual(['normal']);

  await page.getByTestId('log-scale').click();
  await expect(page.getByTestId('log-scale')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => axes(page)).toEqual(['logarithm']);

  // Every pane of a layout follows.
  await page.getByTestId('layout').selectOption('two-wide');
  await expect.poll(() => axes(page)).toEqual(['logarithm', 'logarithm']);

  await page.getByTestId('log-scale').click();
  await expect.poll(() => axes(page)).toEqual(['normal', 'normal']);
});
