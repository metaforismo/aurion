// The living planet, from the front door to a founded district: the title
// screen in both languages, a new story, the rooms of government, saving
// and coming back.

import { expect, test, type Page } from '@playwright/test';

/** Begin a world and wait until its planet is on screen. */
async function begin(page: Page, mode: 'story' | 'free' | 'creative'): Promise<void> {
  await page.goto('/it');
  await page.getByTestId(`title-${mode}`).click();
  await page.getByTestId('begin').click();
  await page.waitForURL(/\/it\/world\//);
  await expect(page.getByTestId('world-canvas')).toHaveAttribute('data-ready', 'true', {
    timeout: 60_000,
  });
}

test.describe('front door', () => {
  test('offers its ways in, in Italian and English', async ({ page }) => {
    await page.goto('/it');
    await expect(page).toHaveTitle(/Aurion/);
    await expect(page.getByRole('heading', { name: 'Aurion', level: 1 })).toBeVisible();
    const menu = page.getByRole('navigation', { name: 'Menu principale' });
    for (const name of ['Storia', 'Mondo libero', 'Creativa'])
      await expect(menu.getByRole('button', { name })).toBeVisible();
    for (const name of ['Atlante', 'Trofei', 'Come si gioca', 'Impostazioni'])
      await expect(menu.getByRole('link', { name })).toBeVisible();
    // Nothing to continue on a first visit.
    await expect(page.getByTestId('title-continue')).toHaveCount(0);

    await page.getByRole('button', { name: 'en', exact: true }).click();
    await page.waitForURL(/\/en(\/|$)/);
    await expect(page.getByRole('button', { name: 'Open world' })).toBeVisible();
  });

  test('says so when there are no worlds yet', async ({ page }) => {
    await page.goto('/it');
    await page.getByTestId('title-worlds').click();
    await expect(page.getByTestId('worlds').getByText('Nessun mondo salvato')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('worlds')).toHaveCount(0);
  });
});

test.describe('living world', () => {
  // The first pictures are drawn on the processor here: leave them room.
  test.setTimeout(120_000);
  test.use({ actionTimeout: 30_000 });

  test('a story opens on its chapter, takes a discovery and is there to continue', async ({
    page,
  }) => {
    await begin(page, 'story');
    const chapter = page.getByTestId('interlude');
    await expect(chapter.getByRole('heading', { name: 'Una sola lampada' })).toBeVisible();
    await page.getByTestId('interlude-go').click();
    await expect(chapter).toHaveCount(0);
    await expect(page.getByTestId('chapter-name')).toHaveText('Una sola lampada');

    await page.getByTestId('page-science').click();
    const room = page.getByTestId('room-science');
    await room.getByTestId('star-longblades').click();
    await room.getByTestId('study').click();
    await expect(room.getByRole('meter', { name: 'In studio' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(room).toHaveCount(0);

    // Weeks go by.
    const game = page.getByTestId('world-game');
    await expect
      .poll(async () => Number(await game.getAttribute('data-tick')), { timeout: 40_000 })
      .toBeGreaterThan(0);

    await page.getByTestId('world-menu').click();
    await page.getByTestId('quit').click();
    await page.waitForURL(/\/it$/);
    await page.getByTestId('title-continue').click();
    await expect(page.getByTestId('chapter-name')).toBeVisible({ timeout: 60_000 });
    await expect(chapter).toHaveCount(0);
  });

  test('every room of government opens and closes', async ({ page }) => {
    await begin(page, 'free');
    for (const id of ['science', 'council', 'powers', 'treasury', 'sky', 'log']) {
      await page.getByTestId(`page-${id}`).click();
      await expect(page.getByTestId(`room-${id}`)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(`room-${id}`)).toHaveCount(0);
    }
  });

  test('a touched place can become a district', async ({ page }) => {
    await begin(page, 'creative');
    await page.waitForTimeout(3_000);
    const canvas = page.getByTestId('world-canvas');
    const box = (await canvas.boundingBox())!;
    const panel = page.getByTestId('place-panel');
    // Round the capital, until a piece of land that can be settled comes up.
    const places = [
      [0.4, 0.68],
      [0.3, 0.6],
      [0.5, 0.72],
      [0.24, 0.52],
      [0.6, 0.66],
      [0.36, 0.44],
      [0.2, 0.7],
      [0.56, 0.4],
    ] as const;
    const vocation = panel.locator('[data-testid^="vocation-"]').first();
    for (const [x, y] of places) {
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
      if (await vocation.isVisible().catch(() => false)) break;
      await page.waitForTimeout(700);
      if (await vocation.isVisible().catch(() => false)) break;
    }
    await expect(vocation).toBeVisible();
    await vocation.click();
    await page.getByTestId('found-confirm').click();
    await expect(page.getByTestId('found-confirm')).toHaveCount(0);
    await expect(panel.getByRole('meter', { name: 'In costruzione' })).toBeVisible();
  });
});
