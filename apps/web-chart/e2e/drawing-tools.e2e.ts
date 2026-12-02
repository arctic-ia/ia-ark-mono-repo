// UI-10: every tool in the drawing panel works: placed with its clicks, still
// there, with the same points, after a reload and after a timeframe change.
// One test per tool, through the real browser and the e2e server.

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** Each tool, how many clicks place it. */
const TOOLS: readonly (readonly [string, number])[] = [
  ['segment', 2],
  ['aiaArrow', 2],
  ['rayLine', 2],
  ['straightLine', 2],
  ['horizontalStraightLine', 1],
  ['horizontalRayLine', 2],
  ['verticalStraightLine', 1],
  ['priceLine', 1],
  ['parallelStraightLine', 3],
  ['fibonacciLine', 2],
  ['aiaRectangle', 2],
  ['aiaCircle', 2],
  ['aiaTriangle', 3],
];

/** Where the clicks go, as fractions of the chart, up to three of them. */
const SPOTS: readonly (readonly [number, number])[] = [
  [0.3, 0.4],
  [0.55, 0.6],
  [0.7, 0.35],
];

interface Drawn {
  readonly name: string;
  readonly points: readonly { readonly timestamp: number | undefined; readonly value: number | undefined }[];
}

function drawings(page: Page): Promise<Drawn[]> {
  return page.evaluate(() =>
    (window.__aiaChart?.getOverlays({ groupId: 'aia-drawings' }) ?? []).map((o) => ({
      name: o.name,
      points: o.points.map((p) => ({ timestamp: p.timestamp, value: p.value })),
    })),
  );
}

async function ready(page: Page): Promise<void> {
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');
}

for (const [tool, clicks] of TOOLS) {
  test(`${tool}: placed with ${clicks} click(s), kept through a reload and a timeframe change`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await ready(page);

    await page.getByTestId(`draw-${tool}`).click();
    const box = await page.getByTestId('chart').boundingBox();
    if (box === null) throw new Error('no chart');
    for (const [x, y] of SPOTS.slice(0, clicks)) {
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      // Clicks too close together are a double-click.
      await page.waitForTimeout(450);
    }
    await expect(page.getByTestId(`draw-${tool}`)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await drawings(page)).map((d) => d.name)).toEqual([tool]);
    const placed = await drawings(page);
    expect(placed[0]?.points.length).toBeGreaterThan(0);
    for (const point of placed[0]?.points ?? []) {
      expect(point.timestamp).toBeDefined();
      expect(point.value).toBeDefined();
    }

    await page.reload();
    await ready(page);
    await expect.poll(() => drawings(page)).toEqual(placed);

    await page.getByTestId('tf-1h').click();
    await ready(page);
    await expect.poll(() => drawings(page)).toEqual(placed);
  });
}
