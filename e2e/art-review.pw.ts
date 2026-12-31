import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import review from '../art-review/artworks/catalog.json' with { type: 'json' };
import base from '../public/artworks/catalog.json' with { type: 'json' };
import { dailyArtwork, jakartaDay } from '../src/game/daily';

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const progress = (page: Page) => page.getByTestId('player-progress');
const heldHardIds = new Set([
  'mandala-garden', 'lantern-night-market', 'coral-reef-city',
  'clockwork-city', 'jungle-temple-ruins', 'galaxy-garden-observatory',
]);

async function choose(locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}

async function paintFirst(page: Page, touch: boolean, studio = false) {
  await page.locator('.canvas-board').scrollIntoViewIfNeeded();
  const findPoint = (regionId?: string) => page.evaluate(({ regionId, touchTarget }) => {
    const candidates = [...document.querySelectorAll<SVGPathElement>('path.canvas-region')]
      .filter((element) => !regionId || element.id === regionId)
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .sort((first, second) => second.rect.width * second.rect.height - first.rect.width * first.rect.height);
    const offsets = touchTarget ? [-5, 0, 5] : [0];
    for (const { element, rect } of candidates) {
      for (const across of [.5, .3, .7, .1, .9]) {
        for (const down of [.5, .3, .7, .1, .9]) {
          const x = Math.round(rect.x + rect.width * across);
          const y = Math.round(rect.y + rect.height * down);
          if (offsets.every((dx) => offsets.every((dy) => document.elementFromPoint(x + dx, y + dy) === element))) {
            const color = element.getAttribute('aria-label')?.match(/, color (\d+),/)?.[1];
            if (color) return { id: element.id, color, x, y };
          }
        }
      }
    }
    throw new Error('No unobstructed region has a safe interior paint target');
  }, { regionId, touchTarget: touch });
  let point = await findPoint();
  if (!studio) {
    const swatch = page.locator(`#palette-color-${point.color}`);
    if (await swatch.getAttribute('aria-pressed') !== 'true') {
      await choose(swatch, touch);
      await expect(swatch).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.canvas-board').scrollIntoViewIfNeeded();
      point = await findPoint(point.id);
    }
  }
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect(page.locator(`#${point.id}`)).toHaveAttribute('aria-label', /, filled$/);
}

async function capture(page: Page, info: TestInfo, name: string, locator?: Locator) {
  const path = info.outputPath(`${name}.png`);
  if (locator) await locator.screenshot({ path, animations: 'disabled' });
  else await page.screenshot({ path, fullPage: true, animations: 'disabled' });
  await info.attach(name, { path, contentType: 'image/png' });
}

test('review Gallery serves all held cards and the base collection', async ({ page, request }, info) => {
  const response = await request.get('/api/v1/catalog');
  expect(response.ok()).toBe(true);
  expect((await response.json()).artworks).toEqual([...base.artworks, ...review.artworks]);
  await page.goto('/');
  for (const entry of review.artworks) {
    const image = page.getByRole('img', { name: `${entry.title} line art` });
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  }
  await capture(page, info, 'sunburst-gallery');
});

test('the six dense Hard packs stay out of the default catalog and short Daily rotation', () => {
  const hard = review.artworks.filter(({ id }) => heldHardIds.has(id));
  expect(new Set(hard.map(({ id }) => id))).toEqual(heldHardIds);
  expect(base.artworks.filter(({ id }) => heldHardIds.has(id))).toEqual([]);
  for (const entry of hard) {
    expect(entry.difficulty).toBe('hard');
    expect(entry.regionCount).toBeGreaterThanOrEqual(250);
    expect(entry.regionCount).toBeLessThanOrEqual(400);
  }
  const collection = [...base.artworks, ...review.artworks];
  const assigned = new Set(Array.from({ length: collection.length }, (_, index) =>
    dailyArtwork(collection, jakartaDay(new Date(Date.UTC(2027, 0, index + 1, 4))))?.id));
  expect(assigned).toEqual(new Set([
    ...base.artworks.filter(({ regionCount }) => regionCount <= 60).map(({ id }) => id),
    'sunburst-treehouse', 'alpine-cabin',
  ]));
});

for (const entry of review.artworks) {
  test(`${entry.title} plays in Solo, Studio and fresh Smart Duel and renders the finished picture`, async ({ page, request }, info) => {
    const touch = info.project.name === 'touch';
    await page.goto('/');
    const card = page.locator('.art-card').filter({ has: page.getByRole('heading', { name: entry.title, exact: true }) });
    if (heldHardIds.has(entry.id)) {
      await expect(card.getByText(`hard · ${entry.regionCount} regions · ${entry.paletteCount} colors`, { exact: true })).toBeVisible();
    }
    await choose(card, touch);
    await expect(page.getByRole('heading', { name: entry.title, exact: true })).toBeVisible();
    for (const mode of ['Solo', 'Studio', 'Smart Duel']) {
      await choose(action(page, `Start ${mode}`), touch);
      await expect(progress(page)).toHaveText(`0/${entry.regionCount}`);
      await paintFirst(page, touch, mode === 'Studio');
      await expect(progress(page)).toHaveText(`1/${entry.regionCount}`);
      if (mode === 'Smart Duel') await expect(page.getByTestId('player-score')).toHaveText('10');
      await capture(page, info, `${entry.id}-${mode.toLowerCase().replace(' ', '-')}`);
      if (heldHardIds.has(entry.id) && mode === 'Solo') {
        for (let step = 0; step < 3; step++) await choose(action(page, 'Zoom in'), touch);
        await expect(action(page, '3.4x')).toBeVisible();
        await capture(page, info, `${entry.id}-solo-detail`, page.locator('.canvas-board'));
        await expect(progress(page)).toHaveText(`1/${entry.regionCount}`);
      }
      await choose(action(page, 'Back to artwork'), touch);
    }
    const geometry = await (await request.get(entry.manifest.replace(/artwork\.json$/, 'regions.json'))).json() as { regions: { id: string }[] };
    await page.evaluate(({ key, regionIds }) => localStorage.setItem(key, JSON.stringify({ regionIds, customColors: {} })), {
      key: `color-duel:album:v2:${entry.id}:${entry.version}:${entry.contentHash}:solo`,
      regionIds: geometry.regions.map(({ id }) => id),
    });
    await page.reload();
    await choose(action(page, 'View finished Solo'), touch);
    const finished = page.getByRole('img', { name: `Finished ${entry.title}`, exact: true });
    await expect(finished).toBeVisible();
    await expect(finished.locator('path[fill-rule="evenodd"]').first()).toBeVisible();
    await capture(page, info, `${entry.id}-finished`, finished);
  });
}

for (const entry of review.artworks.filter(({ regionCount }) => regionCount <= 60)) {
  test(`${entry.title} enters the short Daily rotation and resumes its first fill`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    const collection = [...base.artworks, ...review.artworks];
    const date = Array.from({ length: collection.length }, (_, day) => new Date(Date.UTC(2027, 0, day + 1, 4)))
      .find((candidate) => dailyArtwork(collection, jakartaDay(candidate))?.id === entry.id);
    if (!date) throw new Error(`${entry.id} is missing from the review Daily pool`);
    await page.clock.setFixedTime(date);
    await page.goto('/app/daily');
    await expect(page.locator('time')).toHaveText(jakartaDay(date));
    await expect(page.getByRole('heading', { name: entry.title, exact: true })).toBeVisible();
    await capture(page, info, `${entry.id}-daily`);
    await choose(action(page, 'Start Daily'), touch);
    await expect(progress(page)).toHaveText(`0/${entry.regionCount}`);
    await paintFirst(page, touch);
    await expect(progress(page)).toHaveText(`1/${entry.regionCount}`);
    await page.reload();
    await choose(action(page, 'Resume Daily'), touch);
    await expect(progress(page)).toHaveText(`1/${entry.regionCount}`);
  });
}
