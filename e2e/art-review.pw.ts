import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import review from '../art-review/artworks/catalog.json' with { type: 'json' };
import base from '../public/artworks/catalog.json' with { type: 'json' };
import { dailyArtwork, jakartaDay } from '../src/game/daily';

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const progress = (page: Page) => page.getByTestId('player-progress');

async function choose(locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}

async function paintFirst(page: Page, touch: boolean, studio = false) {
  await page.locator('.canvas-board').scrollIntoViewIfNeeded();
  const point = await page.evaluate((freeColor) => {
    const selected = document.querySelector('.palette-panel button[id^="palette-color-"][aria-pressed="true"]')?.id.split('-').at(-1);
    const candidates = [...document.querySelectorAll<SVGPathElement>('path.canvas-region')]
      .filter((element) => freeColor || element.getAttribute('aria-label')?.includes(`color ${selected},`));
    for (const element of candidates) {
      const rect = element.getBoundingClientRect();
      for (const across of [.5, .3, .7, .1, .9]) {
        for (const down of [.5, .3, .7, .1, .9]) {
          const x = rect.x + rect.width * across;
          const y = rect.y + rect.height * down;
          if (document.elementFromPoint(x, y) === element) return { id: element.id, x, y };
        }
      }
    }
    throw new Error('No unobstructed region matches the active swatch');
  }, studio);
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

for (const entry of review.artworks) {
  test(`${entry.title} plays in Solo, Studio and fresh Smart Duel and renders the finished picture`, async ({ page, request }, info) => {
    const touch = info.project.name === 'touch';
    await page.goto('/');
    const card = page.locator('.art-card').filter({ has: page.getByRole('heading', { name: entry.title, exact: true }) });
    await choose(card, touch);
    await expect(page.getByRole('heading', { name: entry.title, exact: true })).toBeVisible();
    for (const mode of ['Solo', 'Studio', 'Smart Duel']) {
      await choose(action(page, `Start ${mode}`), touch);
      await expect(progress(page)).toHaveText(`0/${entry.regionCount}`);
      await paintFirst(page, touch, mode === 'Studio');
      await expect(progress(page)).toHaveText(`1/${entry.regionCount}`);
      if (mode === 'Smart Duel') await expect(page.getByTestId('player-score')).toHaveText('10');
      await capture(page, info, `${entry.id}-${mode.toLowerCase().replace(' ', '-')}`);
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
