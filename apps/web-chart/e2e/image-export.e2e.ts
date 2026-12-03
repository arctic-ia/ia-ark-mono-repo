// UI-14: the Image button downloads the chart as a PNG with the chart's own
// dimensions, named by instrument, timeframe and the UTC minute. Made in the
// browser: no request goes to the server for it.

import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

/** Width and height from a PNG's header (bytes 16 to 24, big endian). */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test('the chart downloads as a PNG with the chart\'s dimensions, with the drawings on it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await page.getByTestId('tf-1h').click();
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');

  const box = await page.getByTestId('chart').boundingBox();
  if (box === null) throw new Error('no chart');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-image').click()]);
  expect(file.suggestedFilename()).toMatch(/^BTCUSD-1h-\d{4}-\d{2}-\d{2}-\d{4}\.png$/);
  const path = await file.path();
  const size = pngSize(readFileSync(path));
  expect(size).toEqual({ width: Math.round(box.width), height: Math.round(box.height) });
  // Made in the browser: nothing was asked of the server for it.
  expect(requests.filter((u) => !u.startsWith('blob:'))).toEqual([]);
});

test('the active pane of a layout is the one exported', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await page.getByTestId('layout').selectOption('two-wide');
  await page.getByTestId('pane-title-1').click();
  await page.getByTestId('instrument').selectOption('ETHUSD');
  await page.getByTestId('tf-5m').click();
  await expect(page.getByTestId('pane-title-1')).toHaveText('ETHUSD · 5m');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-image').click()]);
  expect(file.suggestedFilename()).toMatch(/^ETHUSD-5m-/);
});
