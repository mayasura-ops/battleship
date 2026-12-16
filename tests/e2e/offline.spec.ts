import { expect, test } from '@playwright/test';

test('offline resume: vs-AI battle survives reload via the Resume card', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByLabel(/Your name/).fill('Tester');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();
  await page.getByRole('button', { name: /Randomize remaining/ }).click();
  await page.getByRole('button', { name: 'Start battle' }).click();
  await page.locator('.board-target .cell:not([disabled])').first().click();
  await expect(page.getByText(/Your turn/)).toBeVisible({ timeout: 15_000 });

  await page.reload();
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(page.locator('.board-target')).toBeVisible();
  await expect(page.locator('.event-log')).toContainText(/fired at/);
});

test('offline resume: local 2P restore lands on the privacy gate, never a board', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByRole('button', { name: /2 players/ }).click();
  await page.getByLabel(/Player 1 name/).fill('Ada');
  await page.getByLabel(/Player 2 name/).fill('Bo');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();
  for (const coord of ['A1', 'A2', 'A3', 'A4', 'A5']) {
    await page.getByRole('button', { name: new RegExp(`^${coord}:`) }).click();
  }
  await page.getByRole('button', { name: /Continue to Bo/ }).click();
  await expect(page.getByRole('heading', { name: 'Pass the device to Bo' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(page.getByRole('heading', { name: 'Pass the device to Bo' })).toBeVisible();
  await expect(page.locator('.board')).toHaveCount(0);
});

test('PWA: service worker serves the offline shell (vs-AI placement opens offline)', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Start — place your fleet/ })).toBeVisible();
  // Wait until the service worker is active.
  await page.waitForFunction(
    async () => {
      const reg = await navigator.serviceWorker?.getRegistration();
      return !!reg?.active;
    },
    undefined,
    { timeout: 20_000 },
  );

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole('button', { name: /Start — place your fleet/ })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByLabel(/Your name/).fill('OfflineTester');
    await page.getByRole('button', { name: /Start — place your fleet/ }).click();
    await expect(page.getByText(/place your fleet \(0\/5 placed\)/)).toBeVisible();
    await page.getByRole('button', { name: /Randomize remaining/ }).click();
    await expect(page.getByText(/place your fleet \(5\/5 placed\)/)).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
