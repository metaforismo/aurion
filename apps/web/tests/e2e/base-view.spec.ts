// The colony seen from the surface: a staged lunar colony, down to the 3D
// base view and back to orbit.

import { expect, test } from '@playwright/test';

import { dismissAllEventModals, startNewGame, waitForPlayReady } from './fixtures';
import { waitForStore } from './helpers/phase3';

test('a colony can be visited on the surface and left again', async ({ page }) => {
  test.slow(); // Two 3D scenes on a software renderer.
  await startNewGame(page, { locale: 'it', scenarioId: 'quick-start', countryId: 'verm-aurelia' });
  await waitForPlayReady(page, 'it');
  await dismissAllEventModals(page);
  await waitForStore(page);

  // Stage a settled Moon: a base, a city, people, and some land with structures.
  await page.evaluate(() => {
    type Root = {
      state: Record<string, unknown> & {
        playerCountryId: string;
        cosmos: Record<string, unknown> & { completed: string[] };
      };
    };
    const store = (
      window as unknown as {
        __aurion: { store: { getState: () => Root; setState: (p: unknown) => void } };
      }
    ).__aurion.store;
    const s = store.getState().state;
    store.setState({
      state: {
        ...s,
        cosmos: {
          ...s.cosmos,
          completed: [...s.cosmos.completed, 'moon_base', 'moon_city'],
          colonies: { moon: { focus: 'balanced', focusChangedAtTick: 0, population: 20_000 } },
          sectors: { moon: { moon_e3: { owner: s.playerCountryId, structures: ['lab', 'mine'] } } },
        },
      },
    });
  });

  // Reaching a new world raises a milestone screen a moment later, and its
  // backdrop swallows clicks: acknowledge whatever is up, then try again.
  const moon = page.getByTestId('view-moon');
  await expect(async () => {
    await dismissAllEventModals(page, { timeoutMs: 1_500 });
    await moon.click({ timeout: 2_000 });
    await expect(moon).toHaveAttribute('aria-checked', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  const colony = page.getByTestId('colony-moon');
  await expect(colony).toBeVisible({ timeout: 20_000 });

  await page.getByTestId('colony-moon-visit').click();
  const base = page.getByTestId('base-moon');
  await expect(base).toBeVisible();
  // The caption counts what stands on the ground.
  const counts = page.getByTestId('base-counts');
  await expect(counts).toContainText('laboratorio');
  await expect(counts).toContainText('miniera');
  await expect(counts).toContainText('cupole');
  // The scene itself came up. (A canvas has a size before anything is drawn
  // on it, so wait for the renderer's own hook.)
  await page.waitForFunction(
    () => Boolean((window as unknown as { __aurion: { base?: unknown } }).__aurion.base),
    undefined,
    {
      timeout: 40_000,
    },
  );

  // Single buildings must stand on their own plots, not all on the hub's:
  // the renderer once drew every one-off building at the same spot.
  const spots = await page.evaluate(() => {
    type Pickable = {
      kind: string;
      mesh: { position: { x: number; z: number }; isInstancedMesh?: boolean };
    };
    const base = (window as unknown as { __aurion: { base: { pickables: Pickable[] } } }).__aurion
      .base;
    return base.pickables
      .filter((p) => !p.mesh.isInstancedMesh)
      .map((p) => `${p.kind}:${Math.round(p.mesh.position.x)}:${Math.round(p.mesh.position.z)}`);
  });
  // A building made of several materials has a mesh for each, all in one spot.
  const buildings = [...new Set(spots)];
  expect(buildings.length).toBeGreaterThanOrEqual(4);
  expect(new Set(buildings.map((s) => s.split(':').slice(1).join(':'))).size).toBe(
    buildings.length,
  );

  await page.getByTestId('base-leave').click({ timeout: 30_000 });
  await expect(base).toBeHidden();
  await expect(colony).toBeVisible();
});

test('the capital can be visited from the globe and left again', async ({ page }) => {
  test.slow();
  await startNewGame(page, { locale: 'it', scenarioId: 'quick-start', countryId: 'verm-aurelia' });
  await waitForPlayReady(page, 'it');
  await dismissAllEventModals(page);

  await page.getByTestId('capital-visit').click();
  const capital = page.getByTestId('base-earth');
  await expect(capital).toBeVisible();
  // The city is a portrait of the nation: towers, houses, factories.
  const counts = page.getByTestId('base-counts');
  await expect(counts).toContainText('grattacieli');
  await expect(counts).toContainText('case');
  await expect(counts).toContainText('fabbriche');

  await page.waitForFunction(
    () => Boolean((window as unknown as { __aurion: { base?: unknown } }).__aurion.base),
    undefined,
    {
      timeout: 40_000,
    },
  );
  // There is daylight: look at what is on screen, over the middle of the sky.
  const box = (await capital.boundingBox())!;
  const skyLight = async () => {
    const shot = await page.screenshot({
      clip: { x: box.x + box.width * 0.35, y: box.y + 190, width: box.width * 0.3, height: 40 },
      timeout: 40_000,
    });
    return page.evaluate(async (b64) => {
      const img = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob(),
      );
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
      c.drawImage(img, 0, 0);
      const d = c.getImageData(0, 0, img.width, img.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (d[i]! + d[i + 1]! + d[i + 2]!) / 3;
      return sum / (d.length / 4);
    }, shot.toString('base64'));
  };
  await expect.poll(skyLight, { timeout: 40_000 }).toBeGreaterThan(110);

  // Night falls and the ambient light goes with it; day brings it back.
  const ambient = () =>
    page.evaluate(
      () =>
        (window as unknown as { __aurion: { base: { scene: { environmentIntensity: number } } } })
          .__aurion.base.scene.environmentIntensity,
    );
  const night = page.getByTestId('base-night');
  // The first frames of a 3D scene keep a machine without a GPU busy.
  await night.click({ timeout: 30_000 });
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(ambient, { timeout: 40_000 }).toBeLessThan(0.1);
  await night.click();
  await expect.poll(ambient, { timeout: 40_000 }).toBeGreaterThan(0.95);

  // The caption folds away.
  await page.getByTestId('base-caption-toggle').click({ timeout: 30_000 });
  await expect(counts).toBeHidden();

  await page.getByTestId('base-leave').click({ timeout: 30_000 });
  await expect(capital).toBeHidden();
  await waitForPlayReady(page, 'it');
});

test('a national work is built from the economy panel and seen in the capital', async ({
  page,
}) => {
  test.slow();
  await startNewGame(page, { locale: 'it', scenarioId: 'quick-start', countryId: 'verm-aurelia' });
  await waitForPlayReady(page, 'it');
  await dismissAllEventModals(page);
  await waitForStore(page);

  const economyTab = page.getByRole('tab', { name: 'Economia' });
  if ((await economyTab.getAttribute('aria-selected')) !== 'true') await economyTab.click();
  const solar = page.getByTestId('work-solar');
  await solar.scrollIntoViewIfNeeded();
  await page.getByTestId('work-solar-build').click();
  // The site opens: progress bar, a way to cancel, a way to go and look.
  await expect(page.getByTestId('work-solar-cancel')).toBeVisible();
  await page.getByTestId('work-solar-see').click();

  const capital = page.getByTestId('base-earth');
  await expect(capital).toBeVisible();
  await expect(page.getByTestId('base-works')).toContainText('Parco solare');

  await page.getByTestId('base-leave').click({ timeout: 30_000 });
  await expect(capital).toBeHidden();
});
