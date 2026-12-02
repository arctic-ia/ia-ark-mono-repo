// UI-08: four markers on one bar (two below, two above, from the test-only
// indicator markersDemo) each keep their own place and none covers another.
// The arrows are found in the chart's canvas by their colour: green below the
// bar, red above, one arrow step further out for each marker after the first
// (marker-stacks.ts; a label adds its own room).

import { expect, test } from '@playwright/test';

const GREEN = [22, 163, 74];
const RED = [220, 38, 38];

test('four markers on one bar are drawn apart, none over another', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
  await page.getByTestId('indicators').selectOption('markersDemo');
  await page.getByTestId('settings-apply').click();
  await expect(page.getByTestId('indicator-chip-markersDemo')).toBeVisible();
  // The marker outputs have arrived when the indicator has points for the newest bars.
  await expect.poll(() => page.evaluate(() => window.__aiaChart?.getIndicators({ name: 'aia-output' }).length ?? 0)).toBe(1);
  await page.waitForTimeout(1500);

  const found = await page.evaluate(
    ({ green, red }) => {
      const chart = window.__aiaChart;
      if (chart === undefined) return undefined;
      const bar = chart.getDataList().at(-3);
      if (bar === undefined) return undefined;
      const spot = (value: number) => {
        const at = chart.convertToPixel({ timestamp: bar.timestamp, value }, { paneId: 'candle_pane' }) as { x?: number; y?: number };
        return { x: Math.round(at.x ?? NaN), y: Math.round(at.y ?? NaN) };
      };
      const colourAt = (x: number, y: number) => {
        let best: number[] | undefined;
        for (const canvas of Array.from(document.querySelectorAll('canvas'))) {
          const ratio = canvas.width / canvas.getBoundingClientRect().width;
          const box = canvas.getBoundingClientRect();
          const px = Math.round((x - box.left) * ratio);
          const py = Math.round((y - box.top) * ratio);
          if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
          const d = canvas.getContext('2d')?.getImageData(px, py, 1, 1).data;
          if (d !== undefined && d[3] !== 0) best = [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
        }
        return best;
      };
      const is = (c: number[] | undefined, want: number[]) => c !== undefined && c.every((v, i) => Math.abs(v - (want[i] ?? 0)) < 12);
      // The chart pane's canvas offset: convertToPixel is relative to the pane.
      const pane = document.querySelector('canvas')?.getBoundingClientRect();
      const origin = { left: 0, top: 0 };
      const dom = chart.getDom('candle_pane', 'main' as never)?.getBoundingClientRect() ?? pane;
      if (dom !== undefined) {
        origin.left = dom.left;
        origin.top = dom.top;
      }
      const low = spot(bar.low);
      const high = spot(bar.high);
      // Arrow body centres: 4 + 5 px out for the first, then 27 px (arrow 14 + label 13) per marker.
      const below = [9, 36].map((d) => is(colourAt(origin.left + low.x, origin.top + low.y + d), green));
      const above = [9, 36].map((d) => is(colourAt(origin.left + high.x, origin.top + high.y - d), red));
      return { below, above };
    },
    { green: GREEN, red: RED },
  );

  expect(found).toEqual({ below: [true, true], above: [true, true] });
  await testInfo.attach('four-markers.png', { body: await page.screenshot(), contentType: 'image/png' });
});
