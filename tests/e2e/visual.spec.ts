import { expect, test } from '@playwright/test';

/** Visual-review captures: desktop placement + battle for every era. */
test('visual: Home theme picker at desktop and mobile widths', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.screenshot({ path: 'test-results/screenshots/home-picker-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.screenshot({ path: 'test-results/screenshots/home-picker-mobile.png', fullPage: true });
});

const ERAS = [
  { id: 'classic', label: 'Classic' },
  { id: 'ancient', label: 'Ancient' },
  { id: 'medieval', label: 'Medieval' },
  { id: 'wwii', label: 'WWII' },
  { id: 'modern', label: 'Modern' },
] as const;

for (const era of ERAS) {
  test(`visual: ${era.label} at desktop width`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    if (era.id !== 'classic') {
      await page.getByRole('button', { name: new RegExp(`^${era.label}`) }).click();
    }
    await page.getByRole('button', { name: /Start — place your fleet/ }).click();
    await page.getByRole('button', { name: /Randomize remaining/ }).click();
    await page.screenshot({
      path: `test-results/screenshots/${era.id}-placement-desktop.png`,
      fullPage: true,
    });

    await page.getByRole('button', { name: 'Start battle' }).click();
    await expect(page.locator('.app')).toHaveAttribute('data-theme', era.id);
    await page.waitForTimeout(200);
    await page.screenshot({
      path: `test-results/screenshots/${era.id}-battle-desktop.png`,
      fullPage: true,
    });
  });
}
