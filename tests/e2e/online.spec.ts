import { expect, test, type Page } from '@playwright/test';

async function placeQuickFleet(page: Page): Promise<void> {
  for (const coord of ['A1', 'A2', 'A3']) {
    await page.getByRole('button', { name: new RegExp(`^${coord}:`) }).click();
  }
  await expect(page.getByText(/place your fleet \(3\/3 placed\)/)).toBeVisible();
}

async function fireAt(page: Page, coord: string): Promise<void> {
  await page
    .locator('.board-target')
    .getByRole('button', { name: new RegExp(`^${coord}: fire at`) })
    .click();
}

test('online two-context: create -> join -> place -> quick battle to a win -> rematch resets', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const hostCtx = await browser.newContext();
  const guestCtx = await browser.newContext();
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();
  try {
    await host.goto('/');
    await host.getByRole('button', { name: /Online \(local server\)/ }).click();
    await host.getByLabel(/Display name/).fill('Ada');
    await host.getByRole('switch', { name: /Quick fleet/ }).click();
    await host.getByRole('button', { name: /Create room/ }).click();
    await expect(host.getByText(/Online room/)).toBeVisible();
    const banner = await host.locator('.online-screen .turn-banner').first().innerText();
    const code = /Online room\s+([A-Z2-9]{6})/.exec(banner)?.[1];
    expect(code).toBeTruthy();

    await guest.goto('/');
    await guest.getByRole('button', { name: /Online \(local server\)/ }).click();
    await guest.getByLabel(/Display name/).fill('Bo');
    await guest.getByLabel(/Room code/).fill(code as string);
    await guest.getByRole('button', { name: /Join room/ }).click();
    await expect(guest.getByText(/Online room/)).toBeVisible();

    await placeQuickFleet(host);
    await host.getByRole('button', { name: 'Submit fleet' }).click();
    await placeQuickFleet(guest);
    await guest.getByRole('button', { name: 'Submit fleet' }).click();

    // Host shoots first (seat 0). Both fleets sit on rows 1-3.
    await expect(host.getByText(/Your turn — click a cell/)).toBeVisible();
    const hostShots = ['A1', 'B1', 'C1', 'D1', 'A2', 'B2', 'C2', 'A3', 'B3'];
    const guestMisses = ['J10', 'I10', 'H10', 'G10', 'F10', 'E10', 'D10', 'C10'];
    for (let i = 0; i < hostShots.length; i++) {
      await fireAt(host, hostShots[i] as string);
      const miss = guestMisses[i];
      if (miss) {
        await expect(guest.getByText(/Your turn — click a cell/)).toBeVisible({ timeout: 15_000 });
        await fireAt(guest, miss);
        await expect(host.getByText(/Your turn — click a cell/)).toBeVisible({ timeout: 15_000 });
      }
    }

    await expect(host.getByRole('heading', { name: 'Ada wins!' })).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Ada wins!' })).toBeVisible();

    // Rematch: both vote -> fresh placement phase with the same (quick) rules.
    await host.getByRole('button', { name: 'Rematch' }).click();
    await guest.getByRole('button', { name: 'Rematch' }).click();
    await expect(host.getByText(/Ada, place your fleet \(0\/3 placed\)/)).toBeVisible({ timeout: 15_000 });
  } finally {
    await hostCtx.close();
    await guestCtx.close();
  }
});

test('online seat-token rejoin after reload restores the battle seat', async ({ browser }) => {
  test.setTimeout(120_000);
  const hostCtx = await browser.newContext();
  const guestCtx = await browser.newContext();
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();
  try {
    await host.goto('/');
    await host.getByRole('button', { name: /Online \(local server\)/ }).click();
    await host.getByLabel(/Display name/).fill('Ada');
    await host.getByRole('switch', { name: /Quick fleet/ }).click();
    await host.getByRole('button', { name: /Create room/ }).click();
    const banner = await host.locator('.online-screen .turn-banner').first().innerText();
    const code = /Online room\s+([A-Z2-9]{6})/.exec(banner)?.[1] as string;
    expect(code).toBeTruthy();

    await guest.goto('/');
    await guest.getByRole('button', { name: /Online \(local server\)/ }).click();
    await guest.getByLabel(/Display name/).fill('Bo');
    await guest.getByLabel(/Room code/).fill(code);
    await guest.getByRole('button', { name: /Join room/ }).click();

    await placeQuickFleet(host);
    await host.getByRole('button', { name: 'Submit fleet' }).click();
    await placeQuickFleet(guest);
    await guest.getByRole('button', { name: 'Submit fleet' }).click();
    await expect(host.getByText(/Your turn — click a cell/)).toBeVisible();

    await fireAt(host, 'A1');
    await expect(guest.getByText(/Your turn — click a cell/)).toBeVisible();

    // Reload: socket drops and rejoin-by-token should restore Bo's seat.
    await guest.reload();
    await expect(guest.getByText(/Your turn — click a cell/)).toBeVisible({ timeout: 20_000 });
    await expect(guest.locator('.board-own')).toContainText(/Bo/);
  } finally {
    await hostCtx.close();
    await guestCtx.close();
  }
});
