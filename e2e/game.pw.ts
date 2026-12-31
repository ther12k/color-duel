import { execFileSync } from 'node:child_process';
import { expect, test, type Locator, type Page } from '@playwright/test';
import sample from '../public/artworks/catalog.json' with { type: 'json' };

const pack = sample.artworks[0];
const packPath = pack.manifest.replace('/artwork.json', '');
const packTitle = pack.title;
const origin = 'http://127.0.0.1:4173';
const packageId = 'r-00001';
const probes = [
  { id: packageId, x: 214, y: 105 }, { id: 'r-00002', x: 82, y: 270 }, { id: 'r-00003', x: 125, y: 190 },
];

async function choose(locator: Locator, touch: boolean) {
  if (touch) await locator.tap();
  else await locator.click();
}

async function tapRegion(page: Page, index: number, touch: boolean) {
  const point = await page.evaluate(({ id, x, y }) => {
    const region = document.querySelector<SVGPathElement>(`#region-${id}`);
    const transform = region?.getScreenCTM();
    if (!region || !transform) throw new Error(`No visible transform for ${id}`);
    for (const dx of [0, -4, 4, -8, 8, -12, 12]) {
      for (const dy of [0, -4, 4, -8, 8, -12, 12]) {
        const screen = new DOMPoint(x + dx, y + dy).matrixTransform(transform);
        if (document.elementFromPoint(screen.x, screen.y) === region) return { x: screen.x, y: screen.y };
      }
    }
    throw new Error(`No unobstructed pointer target for ${id}`);
  }, probes[index]);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

function mask(page: Page, id = packageId) { return page.locator(`#region-${id}`); }

async function openSample(page: Page, touch: boolean) {
  await page.goto('/');
  await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
  await expect(page.getByRole('heading', { name: packTitle })).toBeVisible();
}

test('fresh gallery, solo save and reveal, fresh local duel and rematch', async ({ page, browser }, info) => {
  const touch = info.project.name === 'touch';
  const errors: string[] = [];
  const consoleMessages: string[] = [];
  const network: string[] = [];
  const outside: string[] = [];
  const screenshot = async (name: string) => {
    const path = info.outputPath(`${name}.png`);
    await page.screenshot({ path, fullPage: true, animations: 'disabled' });
    await info.attach(name, { path, contentType: 'image/png' });
  };
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => consoleMessages.push(`${message.type()}: ${message.text()}`));
  page.on('response', (response) => network.push(`${response.status()} ${response.url()}`));
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(`${origin}/`)) return route.continue();
    outside.push(route.request().url());
    return route.abort();
  });
  try {
    await page.goto('/');
    const card = page.getByRole('img', { name: `${packTitle} line art` });
    await expect(card).toBeVisible();
    await expect.poll(() => card.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(100);
    expect(network.filter((line) => /\/(artwork|regions|palette|paint)\.json/.test(line))).toEqual([]);
    await screenshot('gallery');
    await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
    await choose(page.getByRole('button', { name: 'Start Solo' }), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
    await expect(page.locator("path[id^='region-']")).toHaveCount(3);
    const label = (number: number) => page.locator('svg text').filter({ hasText: new RegExp(`^${number}$`) });
    await expect(label(1)).toBeVisible();
    await screenshot('solo-before');
    await choose(label(1), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
    await tapRegion(page, 0, touch);
    await expect(mask(page)).toHaveAttribute('fill', 'transparent');
    await expect(label(2)).toBeVisible();
    await expect.poll(() => label(2).evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === element;
    })).toBe(true);
    await expect(label(3)).toBeVisible();
    await expect(page.locator('path[fill="#4C7FE8"][stroke="#29383E"]')).toBeVisible();
    await expect(page.getByTestId('player-progress')).toHaveText('1/3');
    await expect(page.getByRole('status')).toHaveText('Saved on this device');
    await screenshot('solo-1-of-3');

    await page.reload();
    await choose(page.getByRole('button', { name: 'Resume Solo' }), touch);
    await expect(mask(page)).toHaveAttribute('fill', 'transparent');
    await expect(page.getByTestId('player-progress')).toHaveText('1/3');
    await screenshot('resume');
    await choose(page.getByRole('button', { name: 'Zoom in' }), touch);
    const board = await mask(page, 'r-00003').boundingBox();
    if (!board) throw new Error('Board not visible for pan');
    const x = board.x + board.width / 2;
    const y = board.y + board.height / 2;
    if (touch) {
      const input = await page.context().newCDPSession(page);
      await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 30, y }] });
      await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await input.detach();
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 24, y, { steps: 4 });
      await page.mouse.up();
    }
    const reset = page.getByRole('button', { name: 'Reset to full view' });
    await expect(async () => {
      if (await reset.isEnabled()) await choose(reset, touch);
      await expect(reset).toBeDisabled({ timeout: 400 });
    }).toPass({ timeout: 3000 });
    await expect(page.getByRole('button', { name: '1.0x' })).toBeVisible();
    await expect(page.getByTestId('player-progress')).toHaveText('1/3');
    await tapRegion(page, 1, touch);
    await expect(page.getByTestId('player-progress')).toHaveText('2/3');
    await tapRegion(page, 2, touch);
    await expect(page.getByText('Picture complete!')).toBeVisible();
    await expect(page.getByRole('img', { name: `Finished ${packTitle}` })).toBeVisible();
    await screenshot('complete');
    await choose(page.getByRole('button', { name: 'Play Again' }), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
    await choose(page.getByRole('button', { name: 'Album', exact: true }), touch);
    await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
    await choose(page.getByRole('button', { name: 'View finished Solo' }), touch);
    await expect(page.getByRole('img', { name: `Finished ${packTitle}` })).toBeVisible();

    await page.clock.install();
    await choose(page.getByRole('button', { name: 'Arena', exact: true }), touch);
    await choose(page.getByRole('button', { name: `Smart Duel · ${packTitle}` }), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
    await expect(page.getByTestId('player-score')).toHaveText('0');
    await expect(mask(page)).not.toHaveAttribute('fill', 'transparent');
    await screenshot('fresh-duel');
    await page.clock.fastForward(3100);
    await expect(page.getByTestId('bot-progress')).toHaveText('1/3');
    await tapRegion(page, 1, touch);
    await expect(page.getByRole('status')).toHaveText('Wrong number · −5 points');
    await expect(mask(page, 'r-00002')).not.toHaveAttribute('fill', 'transparent');
    await tapRegion(page, 0, touch);
    await expect(page.getByTestId('player-score')).toHaveText('5');
    await tapRegion(page, 0, touch);
    await expect(page.getByTestId('player-score')).toHaveText('5');
    await page.clock.fastForward(23_000);
    await expect(page.getByText('The bot won')).toBeVisible();
    await expect(page.getByText(/Practice round — no rewards/)).toBeVisible();
    await screenshot('duel-result');
    await choose(page.getByRole('button', { name: 'Rematch' }), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
    await choose(page.getByRole('button', { name: 'Back to artwork' }), touch);
    await choose(page.getByRole('button', { name: 'Quick Match' }), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
    await page.clock.fastForward(23_000);
    await expect(page.getByText('No contest', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
    expect(outside).toEqual([]);
    expect(network.filter((line) => /^[45]/.test(line))).toEqual([]);
  } finally {
    const metadata = {
      head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      lugas: '7b26fe12cd08f9e7f640761666425ac2afe6af68', contentHash: pack.contentHash, releaseHash: pack.releaseHash,
      browser: browser.version(), viewport: page.viewportSize(), touch, timestamp: new Date().toISOString(), errors, consoleMessages, network, outside,
    };
    await info.attach('run-metadata', { body: JSON.stringify(metadata, null, 2), contentType: 'application/json' });
  }
});

test('catalog failure, empty, malformed and mixed catalog recover with no dead starts', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let state = 'offline';
  await page.route('**/api/v1/catalog', async (route) => {
    if (state === 'offline') return route.abort();
    if (state === 'malformed') return route.fulfill({ contentType: 'application/json', body: '{' });
    return route.fulfill({ json: { ...sample, artworks: state === 'empty' ? [] : [{ ...pack, version: '9.9.9' }, pack] } });
  });
  await page.goto('/app/arena');
  await expect(page.getByText('Couldn’t load the gallery')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quick Match' })).toHaveCount(0);
  await choose(page.getByRole('button', { name: 'Daily', exact: true }), touch);
  await expect(page.getByText(/No daily challenge is scheduled/)).toBeVisible();
  await choose(page.getByRole('button', { name: 'Back to Gallery' }), touch);
  state = 'empty';
  await choose(page.getByRole('button', { name: 'Retry catalog' }), touch);
  await expect(page.getByText('No artwork available')).toBeVisible();
  state = 'malformed';
  await choose(page.getByRole('button', { name: 'Retry catalog' }), touch);
  await expect(page.getByText('Couldn’t load the gallery')).toBeVisible();
  state = 'mixed';
  await choose(page.getByRole('button', { name: 'Retry catalog' }), touch);
  await expect(page.getByText('Some catalog entries are unavailable.')).toBeVisible();
  await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
  await choose(page.getByRole('button', { name: 'Start Solo' }), touch);
  await expect(page.getByTestId('player-progress')).toHaveText('0/3');
  await page.goto('/app/play/unknown');
  await expect(page.getByText('Artwork not found')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const file of ['artwork.json', 'palette.json', 'paint.json', 'regions.json', 'card-lineart.svg']) {
  test(`missing ${file} never starts a round and can be retried`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    const asset = `**${packPath}/${file}`;
    await page.route(asset, (route) => route.fulfill({ status: 404, headers: { 'cache-control': 'no-store' } }));
    await openSample(page, touch);
    if (file.endsWith('.svg')) await expect(page.getByText('Preview unavailable')).toBeVisible();
    await choose(page.getByRole('button', { name: 'Start Solo' }), touch);
    await expect(page.getByText('Couldn’t open this artwork')).toBeVisible();
    await expect(page.getByTestId('player-progress')).toHaveCount(0);
    await page.unroute(asset);
    await choose(page.getByRole('button', { name: 'Retry artwork' }), touch);
    await expect(page.getByTestId('player-progress')).toHaveText('0/3');
  });
}

test('slow pack is cancelled on exit; a device write failure is visible and never claims a save', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); }; });
  const asset = `**${packPath}/regions.json`;
  let unblock: () => void = () => {};
  const blocked = new Promise<void>((resolve) => { unblock = resolve; });
  let requests = 0;
  await page.route(asset, async (route) => { requests++; await blocked; await route.continue().catch(() => {}); });
  await openSample(page, touch);
  const start = page.getByRole('button', { name: 'Start Solo' });
  await choose(start, touch);
  await expect(start).toBeDisabled();
  await expect.poll(() => requests).toBe(1);
  await choose(page.getByRole('button', { name: 'Back to Gallery' }), touch);
  unblock();
  await page.unroute(asset);
  await expect(page.getByRole('heading', { name: 'Gallery' })).toBeVisible();
  await expect(page.getByTestId('player-progress')).toHaveCount(0);
  await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
  await choose(start, touch);
  await expect(page.getByTestId('player-progress')).toHaveText('0/3');
  await tapRegion(page, 0, touch);
  await expect(page.getByRole('status')).toHaveText('Not saved — device storage is unavailable.');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Resume Solo' })).toHaveCount(0);
});
