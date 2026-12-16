import { expect, test, type Page } from '@playwright/test';

async function continuePrivacy(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { name: `Pass the device to ${name}` })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`I’m ${name}.*continue`, 'i') }).click();
}

/** Place the fleet on rows 1–5: Carrier A1·, Battleship A2·, Cruiser A3·, Submarine A4·, Destroyer A5· */
async function placeFleetOnRows1To5(page: Page): Promise<void> {
  for (const coord of ['A1', 'A2', 'A3', 'A4', 'A5']) {
    await page.getByRole('button', { name: new RegExp(`^${coord}:`) }).click();
  }
  await expect(page.getByText(/place your fleet \(5\/5 placed\)/)).toBeVisible();
}

async function fireAt(page: Page, coord: string, nextPlayer?: string): Promise<void> {
  await page
    .locator('.board-target')
    .getByRole('button', { name: new RegExp(`^${coord}: fire at`) })
    .click();
  if (nextPlayer) {
    await continuePrivacy(page, nextPlayer);
  }
}

test('full game vs Easy AI reaches a winner (placement gating, keyboard rotate + fire)', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto('/');

  await page.getByLabel(/Your name/).fill('Tester');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();

  // Placement gating: cannot start battle until all five ships are placed.
  await expect(page.getByRole('button', { name: 'Start battle' })).toBeDisabled();

  // Keyboard rotation toggles orientation.
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: /Rotate \(vertical\)/ })).toBeVisible();
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: /Rotate \(horizontal\)/ })).toBeVisible();

  await page.getByRole('button', { name: /Randomize remaining/ }).click();
  await expect(page.getByRole('button', { name: 'Start battle' })).toBeEnabled();
  await page.getByRole('button', { name: 'Start battle' }).click();

  const winsHeading = page.getByRole('heading', { name: / wins!$/ });
  const targetCells = page.locator('.board-target .cell:not([disabled])');

  // Fire at the first available target cell until someone wins. The first
  // shot is fired by keyboard (focus + Enter) to prove keyboard play works.
  for (let shot = 0; shot < 100; shot++) {
    if (await winsHeading.isVisible()) break;
    const first = targetCells.first();
    await expect(first).toBeVisible();
    if (shot === 0) {
      await first.focus();
      await page.keyboard.press('Enter');
    } else {
      await first.click();
    }
    // Wait for the computer's reply (or the game to end).
    await expect
      .poll(
        async () =>
          (await winsHeading.isVisible()) ||
          (await page.getByText(/Your turn — click a cell/).isVisible()),
        { timeout: 15_000, intervals: [100, 250] },
      )
      .toBe(true);
  }

  await expect(winsHeading).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible();
});

test('local 2-player: deterministic fleets, privacy handovers, Ada sinks Bo and wins; rematch resets', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/');

  await page.getByRole('button', { name: /2 players/ }).click();
  await page.getByLabel(/Player 1 name/).fill('Ada');
  await page.getByLabel(/Player 2 name/).fill('Bo');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();

  // Ada places, hands over behind the privacy gate, Bo places.
  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: /Continue to Bo/ }).click();
  await continuePrivacy(page, 'Bo');
  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: 'Start battle' }).click();
  await continuePrivacy(page, 'Ada');

  // Bo's fleet (both players used the same layout): all of Ada's shots are
  // hits in this order; Bo only ever fires into water (rows 9–10).
  const adaShots = [
    'A1', 'B1', 'C1', 'D1', 'E1', // Carrier
    'A2', 'B2', 'C2', 'D2', // Battleship
    'A3', 'B3', 'C3', // Cruiser
    'A4', 'B4', 'C4', // Submarine
    'A5', 'B5', // Destroyer (final shot wins)
  ];
  const boMisses = [
    'J10', 'I10', 'H10', 'G10', 'F10', 'E10', 'D10', 'C10', 'B10', 'A10',
    'J9', 'I9', 'H9', 'G9', 'F9', 'E9',
  ];

  for (let i = 0; i < boMisses.length; i++) {
    await fireAt(page, adaShots[i] as string, 'Bo');
    await fireAt(page, boMisses[i] as string, 'Ada');
  }
  await fireAt(page, adaShots.at(-1) as string); // winning shot: no privacy gate after

  await expect(page.getByRole('heading', { name: 'Ada wins!' })).toBeVisible();
  await expect(page.getByText(/All five of Bo/)).toBeVisible();

  // Rematch: fresh placement phase for Ada, same names/mode.
  await page.getByRole('button', { name: 'Rematch' }).click();
  await expect(page.getByText(/Ada, place your fleet \(0\/5 placed\)/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue to Bo/ })).toBeDisabled();
});

test('mobile viewport: no horizontal overflow on the home screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Start — place your fleet/ })).toBeVisible();

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
});

const ERA_SMOKES = [
  { id: 'classic', label: 'Classic', carrier: 'Carrier' },
  { id: 'ancient', label: 'Ancient', carrier: 'Quinquereme' },
  { id: 'medieval', label: 'Medieval', carrier: 'Carrack' },
  { id: 'wwii', label: 'WWII', carrier: 'Aircraft Carrier' },
  { id: 'modern', label: 'Modern', carrier: 'Supercarrier' },
] as const;

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
}

for (const era of ERA_SMOKES) {
  test(`era smoke: ${era.label} (mobile picker, overlays, one shot)`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    // Theme cards keep aria-pressed semantics and are chosen on Home only.
    const card = page.getByRole('button', { name: new RegExp(`^${era.label}`) });
    // Classic is the picker's initial selection; other eras start unselected.
    await expect(card).toHaveAttribute('aria-pressed', era.id === 'classic' ? 'true' : 'false');
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expectNoHorizontalOverflow(page);

    await page.getByLabel(/Your name/).fill('Tester');
    await page.getByRole('button', { name: /Start — place your fleet/ }).click();

    // The era's length-5 name appears in the placement picker.
    await expect(page.getByRole('button', { name: new RegExp(era.carrier) })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/screenshots/${era.id}-placement-mobile.png`,
      fullPage: true,
    });

    await page.getByRole('button', { name: /Randomize remaining/ }).click();
    await page.getByRole('button', { name: 'Start battle' }).click();

    await expect(page.locator('.app')).toHaveAttribute('data-theme', era.id);
    // All eras now have raster artwork overlays on the own board.
    expect(await page.locator('.board-own .ship-overlay').count()).toBeGreaterThan(0);
    expect(await page.locator('.board-own .ship-overlay img').count()).toBeGreaterThan(0);
    // Fog of war: no defender silhouette before any ship has sunk.
    expect(await page.locator('.board-target .ship-overlay').count()).toBe(0);
    await page.screenshot({
      path: `test-results/screenshots/${era.id}-battle-mobile.png`,
      fullPage: true,
    });

    // Fire one shot; the app stays playable in every era.
    await page.locator('.board-target .cell:not([disabled])').first().click();
    await expect(page.locator('.event-log')).toContainText(/fired at/);
  });
}

test('leak regression: vs-AI view stays on human perspective during aiming pause', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByLabel(/Your name/).fill('Tester');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();
  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: 'Start battle' }).click();

  // Fire one shot, then poll the DOM synchronously during the ~700ms pause.
  await page
    .locator('.board-target')
    .getByRole('button', { name: /^J10: fire at/ })
    .click();

  const snapshot = () =>
    page.evaluate(() => ({
      banner: document.body.innerText.includes('Computer is aiming…'),
      ownTitle: document.querySelector('.board-own .board-title')?.textContent ?? '',
      targetTitle: document.querySelector('.board-target .board-title')?.textContent ?? '',
      targetOverlays: document.querySelectorAll('.board-target .ship-overlay').length,
      targetEnabled: document.querySelectorAll('.board-target .cell:not([disabled])').length,
      ownShipCells: document.querySelectorAll('.board-own .ship-cell').length,
      ownOverlays: document.querySelectorAll('.board-own .ship-overlay').length,
    }));

  await expect
    .poll(
      async () => {
        const s = await snapshot();
        return (
          s.banner &&
          s.ownTitle.includes('Tester') &&
          s.targetTitle.includes('Computer') &&
          s.targetOverlays === 0 &&
          s.targetEnabled === 0 &&
          s.ownShipCells === 17 &&
          s.ownOverlays === 5
        );
      },
      { timeout: 5_000, intervals: [30, 50] },
    )
    .toBe(true);

  await expect(page.getByText(/Your turn/)).toBeVisible({ timeout: 10_000 });
});

test('credits dialog opens from footer and lists a licence link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Start — place your fleet/ })).toBeVisible();
  await page.getByRole('button', { name: /Image credits/ }).click();
  await expect(page.getByRole('heading', { name: /Image credits/ })).toBeVisible();
  const licence = page.getByRole('link').first();
  await expect(licence).toBeVisible();
  await expect(page.locator('.credits-list')).toContainText(/CC0/);
  await page.getByRole('button', { name: /Close/ }).click();
  await expect(page.getByRole('heading', { name: /Image credits/ })).toHaveCount(0);
});

test('home under npm run serve shows the server shutdown button', async ({ page }) => {
  // The e2e webServer fixture now runs the real local server (server.mjs),
  // whose config endpoint advertises shutdown (+ online play).
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Start — place your fleet/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Stop & exit server/ })).toBeVisible();
});

test('Stop & exit mid-battle returns Home with settings kept', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByLabel(/Your name/).fill('Tester');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();
  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: 'Start battle' }).click();
  await page.locator('.board-target .cell:not([disabled])').first().click();
  await expect(page.getByText(/Your turn/)).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: /^Stop & exit$/ }).click();
  await expect(page.getByText(/current game will be discarded/)).toBeVisible();
  // Cancel keeps the game.
  await page.getByRole('button', { name: /Cancel/ }).click();
  await expect(page.locator('.board-target')).toBeVisible();

  await page.getByRole('button', { name: /^Stop & exit$/ }).click();
  await page.getByRole('button', { name: /Discard game and exit/ }).click();
  await expect(page.getByRole('button', { name: /Start — place your fleet/ })).toBeVisible();
  await expect(page.getByLabel(/Your name/)).toHaveValue('Tester');
});

async function markCell(page: Page, coord: string): Promise<void> {
  await page
    .locator('.board-target')
    .getByRole('button', { name: new RegExp(`^${coord}: mark target`) })
    .click();
}

test('Salvo local 2P: Ada fires 5, Bo fires 2 and sinks destroyer, Ada quota drops to 4', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByRole('button', { name: /2 players/ }).click();
  await page.getByRole('switch', { name: /Salvo mode/ }).click();
  await expect(page.getByRole('switch', { name: /Salvo mode/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel(/Player 1 name/).fill('Ada');
  await page.getByLabel(/Player 2 name/).fill('Bo');
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();

  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: /Continue to Bo/ }).click();
  await continuePrivacy(page, 'Bo');
  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: 'Start battle' }).click();
  await continuePrivacy(page, 'Ada');

  await expect(page.locator('.salvo-counter')).toContainText(/mark up to 5 cells \(0 marked\)/);
  // Ada marks Bo's Carrier row (A1-E1) and fires all 5.
  for (const coord of ['A1', 'B1', 'C1', 'D1', 'E1']) await markCell(page, coord);
  await expect(page.locator('.salvo-counter')).toContainText(/\(5 marked\)/);
  await page.getByRole('button', { name: /Fire Salvo \(5\)/ }).click();
  // Salvo resolves paced, then hands over behind privacy (battle log unmounts).
  await expect(page.getByRole('heading', { name: 'Pass the device to Bo' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /I’m Bo.*continue/i }).click();

  // Bo marks only 2 (Ada's Destroyer A5,B5) and fires fewer than quota.
  // Bo lost his Carrier to Ada's salvo, so his quota at turn start is 4.
  await expect(page.locator('.salvo-counter')).toContainText(/mark up to 4 cells/);
  await markCell(page, 'A5');
  await markCell(page, 'B5');
  await page.getByRole('button', { name: /Fire Salvo \(2\)/ }).click();
  await expect(page.getByRole('heading', { name: 'Pass the device to Ada' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /I’m Ada.*continue/i }).click();

  // Ada lost her Destroyer on Bo's turn, so her snapshot quota is now 4.
  await expect(page.locator('.salvo-counter')).toContainText(/mark up to 4 cells \(0 marked\)/);
  await expect(page.locator('.salvo-counter')).toContainText(/Your ships afloat: 4/);
  await page.screenshot({ path: 'test-results/screenshots/salvo-local.png', fullPage: true });
});

test('Salvo vs AI: computer fires its full quota before returning the turn', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.getByLabel(/Your name/).fill('Tester');
  await page.getByRole('switch', { name: /Salvo mode/ }).click();
  await page.getByRole('button', { name: /Start — place your fleet/ }).click();
  await placeFleetOnRows1To5(page);
  await page.getByRole('button', { name: 'Start battle' }).click();

  await expect(page.locator('.salvo-counter')).toContainText(/mark up to 5 cells/);
  await markCell(page, 'J10');
  await markCell(page, 'I10');
  await page.getByRole('button', { name: /Fire Salvo \(2\)/ }).click();

  // Computer salvo: aiming banner stable, then 5 computer shots in the log.
  await expect(page.getByText(/Computer is aiming…/)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.board-own .board-title')).toContainText(/Tester/);
  await expect(page.locator('.board-target .ship-overlay')).toHaveCount(0);
  await expect(page.locator('.turn-banner')).toContainText(/Your turn/, { timeout: 20_000 });
  await expect
    .poll(
      async () => {
        const t = await page.locator('.event-log').innerText();
        return t.match(/Computer fired at/g)?.length ?? 0;
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThanOrEqual(5);
});
