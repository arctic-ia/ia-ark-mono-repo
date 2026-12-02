// UI-07: the features list says what ships. It carries no placeholder about a
// missing feature list, and every listed feature's control is on the page.

import { expect, test } from '@playwright/test';

test('the features list has no placeholder text and every listed feature exists in the app', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toHaveAttribute('data-series', 'ready');

  await page.getByTestId('features-open').click();
  const dialog = page.getByTestId('features-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/reconciled|community doc/i);

  const controls = await dialog.getByTestId('feature').evaluateAll((items) => items.map((i) => i.getAttribute('data-control') ?? ''));
  expect(controls.length).toBeGreaterThan(0);
  for (const control of controls) {
    // The dialog is an overlay: the controls it lists stay in the page behind it.
    await expect(page.getByTestId(control).first(), control).toBeAttached();
  }

  await dialog.getByTestId('features-close').click();
  await expect(dialog).toBeHidden();
});
