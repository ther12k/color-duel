import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import sample from '../public/artworks/catalog.json' with { type: 'json' };
import geometry from '../public/artworks/qa-composition/0.1.5/regions.json' with { type: 'json' };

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
  await expect(mask(page, probes[index].id)).toBeVisible();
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

    const activity = await page.evaluate(() => localStorage.getItem('color-duel:return:v1'));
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
    expect(await page.evaluate(() => localStorage.getItem('color-duel:return:v1'))).toBe(activity);
    expect(errors).toEqual([]);
    expect(outside).toEqual([]);
    expect(network.filter((line) => /^[45]/.test(line))).toEqual([]);
  } finally {
    const metadata = {
      head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      lugas: '7b26fe12cd08f9e7f640761666425ac2afe6af68', contentHash: pack.contentHash, releaseHash: pack.releaseHash,
      catalog: sample.revision, packs: sample.artworks.map(({ id, version, releaseHash }) => ({ id, version, releaseHash })),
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
  await expect(page.getByText('Couldn’t load the gallery')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Daily' })).toHaveCount(0);
  await choose(page.getByRole('button', { name: 'Gallery', exact: true }), touch);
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

function action(page: Page, name: string) { return page.getByRole('button', { name, exact: true }); }
function custom(page: Page) { return page.getByLabel('Custom paint color'); }
function finished(page: Page) { return page.getByRole('img', { name: `Finished ${packTitle}` }); }
function progress(page: Page) { return page.getByTestId('player-progress'); }

function storedAttempt(page: Page, mode: 'solo' | 'smart-duel') {
  return page.evaluate((suffix) => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('color-duel:album:') && name.endsWith(`:${suffix}`));
    return key ? JSON.parse(localStorage.getItem(key)!) : null;
  }, mode);
}

test('CD-01: Play Again keeps the finished Studio painting until explicit replacement', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  await openSample(page, touch);
  await choose(action(page, 'Start Studio'), touch);
  await custom(page).fill('#aabbcc');
  for (const index of [0, 1, 2]) await tapRegion(page, index, touch);
  await expect(finished(page).locator('path[fill="#aabbcc"]')).toHaveCount(3);
  await choose(action(page, 'Play Again'), touch);
  await expect(progress(page)).toHaveText('0/3');
  await custom(page).fill('#abcd12');
  await tapRegion(page, 0, touch);
  await page.reload();
  await choose(action(page, 'View finished Studio'), touch);
  await expect(finished(page).locator('path[fill="#aabbcc"]')).toHaveCount(3);
  await choose(action(page, 'Back to artwork'), touch);
  await choose(action(page, 'Resume Studio'), touch);
  await expect(progress(page)).toHaveText('1/3');
  await expect(mask(page)).toHaveAttribute('fill', '#abcd12');
  await custom(page).fill('#abcd12');
  for (const index of [1, 2]) await tapRegion(page, index, touch);
  await page.reload();
  await choose(action(page, 'View finished Studio'), touch);
  await expect(finished(page).locator('path[fill="#aabbcc"]')).toHaveCount(3);
  await choose(action(page, 'Back to artwork'), touch);
  await choose(action(page, 'Resume Studio'), touch);
  await expect(finished(page).locator('path[fill="#abcd12"]')).toHaveCount(3);
  await choose(action(page, 'Replace finished Studio'), touch);
  await page.reload();
  await expect(action(page, 'Resume Studio')).toHaveCount(0);
  await choose(action(page, 'View finished Studio'), touch);
  await expect(finished(page).locator('path[fill="#abcd12"]')).toHaveCount(3);
});

for (const mode of ['Solo', 'Studio'] as const) {
  test(`CD-01: New ${mode} never merges a previous partial draft`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    await openSample(page, touch);
    await choose(action(page, `Start ${mode}`), touch);
    if (mode === 'Studio') await custom(page).fill('#aabbcc');
    await tapRegion(page, 0, touch);
    await choose(action(page, 'Back to artwork'), touch);
    await choose(action(page, `New ${mode}`), touch);
    await expect(progress(page)).toHaveText('0/3');
    if (mode === 'Studio') await custom(page).fill('#abcd12');
    else await choose(page.locator('#palette-color-2'), touch);
    await tapRegion(page, 1, touch);
    await page.reload();
    await choose(action(page, `Resume ${mode}`), touch);
    await expect(progress(page)).toHaveText('1/3');
    await expect(mask(page)).not.toHaveAttribute('fill', mode === 'Studio' ? '#aabbcc' : 'transparent');
    await expect(mask(page, probes[1].id)).toHaveAttribute('fill', mode === 'Studio' ? '#abcd12' : 'transparent');
  });

  test(`CD-02: ${mode} retries the complete snapshot after the first write fails`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    const colors = ['#aabbcc', '#abcd12', '#123abc'];
    await page.addInitScript(() => {
      const original = Storage.prototype.setItem;
      let first = true;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('color-duel:album:') && first) {
          first = false;
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return original.call(this, key, value);
      };
    });
    await openSample(page, touch);
    await choose(action(page, `Start ${mode}`), touch);
    for (const index of [0, 1, 2]) {
      if (mode === 'Studio') await custom(page).fill(colors[index]);
      await tapRegion(page, index, touch);
      if (index === 0) await expect(page.getByRole('status')).toHaveText('Not saved — device storage is unavailable.');
    }
    await expect(progress(page)).toHaveText('3/3');
    await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible();
    await page.reload();
    await expect(action(page, `View finished ${mode}`)).toBeVisible();
    await choose(action(page, `View finished ${mode}`), touch);
    await expect(progress(page)).toHaveText('3/3');
    await expect(finished(page)).toBeVisible();
    if (mode === 'Studio') for (const color of colors) await expect(finished(page).locator(`path[fill="${color}"]`)).toHaveCount(1);
  });
}

const regionAction = (page: Page, number: number, filled = false) => action(page, `Region ${number}, color ${number}, ${filled ? 'filled' : 'unfilled'}`);

for (const entry of ['Start Smart Duel', `Smart Duel · ${packTitle}`, 'Quick Match']) {
  for (const hasFinished of [false, true]) {
    test(`CD-10: ${entry} preserves the Solo draft ${hasFinished ? 'with' : 'without'} a finished copy`, async ({ page }, info) => {
      const touch = info.project.name === 'touch';
      await page.clock.install();
      await openSample(page, touch);
      await choose(action(page, 'Start Solo'), touch);
      if (hasFinished) {
        for (const index of [0, 1, 2]) await tapRegion(page, index, touch);
        await expect(finished(page)).toBeVisible();
        await choose(action(page, 'Play Again'), touch);
      }
      for (const index of [0, 1]) await tapRegion(page, index, touch);
      await expect(progress(page)).toHaveText('2/3');
      const draft = { regionIds: probes.slice(0, 2).map(({ id }) => id), customColors: {} };
      const solo = hasFinished ? { regionIds: probes.map(({ id }) => id), customColors: {}, draft } : draft;
      expect(await storedAttempt(page, 'solo')).toEqual(solo);

      await choose(action(page, entry === 'Start Smart Duel' ? 'Back to artwork' : 'Arena'), touch);
      await choose(action(page, entry), touch);
      await expect(progress(page)).toHaveText('0/3');
      await expect(page.getByTestId('player-score')).toHaveText('0');
      await choose(action(page, 'Color 3, 1 remaining'), touch);
      await tapRegion(page, 2, touch);
      await page.clock.fastForward(23_000);
      await expect(page.getByRole('heading', { name: 'The bot won' })).toBeVisible();
      await expect(page.getByTestId('bot-progress')).toHaveText('3/3');
      await expect(page.getByRole('status')).toHaveText('Saved on this device');
      const duel = { regionIds: [probes[2].id], customColors: {} };
      expect(await storedAttempt(page, 'smart-duel')).toEqual(duel);
      await choose(action(page, 'Rematch'), touch);
      await expect(progress(page)).toHaveText('0/3');
      await expect(page.getByTestId('bot-progress')).toHaveText('0/3');
      await page.clock.fastForward(23_000);
      await expect(page.getByRole('heading', { name: 'No contest' })).toBeVisible();
      expect(await storedAttempt(page, 'smart-duel')).toEqual(duel);

      await page.reload();
      expect(await storedAttempt(page, 'solo')).toEqual(solo);
      await choose(action(page, 'Album'), touch);
      await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
      if (hasFinished) {
        await choose(action(page, 'View finished Solo'), touch);
        await expect(finished(page)).toBeVisible();
        await choose(action(page, 'Back to artwork'), touch);
      }
      await choose(action(page, 'Resume Solo'), touch);
      await expect(progress(page)).toHaveText('2/3');
      for (const number of [1, 2, 3]) await expect(regionAction(page, number, number < 3)).toBeVisible();
    });
  }
}

for (const finish of ['last fill', 'deadline']) {
  test(`CD-02: Arena result recovers a write failure at the ${finish}`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    const indices = finish === 'last fill' ? [0, 1, 2] : [0, 2];
    await page.clock.install();
    await page.addInitScript((failAt) => {
      const original = Storage.prototype.setItem;
      let writes = 0;
      Storage.prototype.setItem = function (key, value) {
        if (key.endsWith(':smart-duel') && ++writes === failAt) throw new DOMException('Quota exceeded', 'QuotaExceededError');
        return original.call(this, key, value);
      };
    }, indices.length);
    await page.goto('/');
    await choose(action(page, 'Arena'), touch);
    await choose(action(page, 'Quick Match'), touch);
    await page.clock.fastForward(3100);
    await expect(page.getByTestId('bot-progress')).toHaveText('1/3');
    for (const index of indices) {
      await choose(action(page, `Color ${index + 1}, 1 remaining`), touch);
      await tapRegion(page, index, touch);
    }
    if (finish === 'deadline') {
      await expect(page.getByRole('status')).toHaveText('Not saved — device storage is unavailable.');
      await page.clock.fastForward(23_000);
    }
    await expect(page.getByRole('heading', { name: finish === 'deadline' ? 'The bot won' : 'You won!' })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Not saved — device storage is unavailable.');
    const snapshot = (painted: number[]) => ({ regionIds: painted.map((index) => probes[index].id), customColors: {} });
    expect(await storedAttempt(page, 'smart-duel')).toEqual(snapshot(indices.slice(0, -1)));

    await choose(action(page, 'Retry save'), touch);
    await expect(page.getByRole('status')).toHaveText('Saved on this device');
    await expect(action(page, 'Retry save')).toHaveCount(0);
    await page.reload();
    expect(await storedAttempt(page, 'smart-duel')).toEqual(snapshot(indices));
    expect(await storedAttempt(page, 'solo')).toBeNull();
  });
}

test('CD-03: keyboard-only paint, repaint and duel scoring use the same rules', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Keyboard navigation is viewport independent');
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(packTitle) }).focus();
  await page.keyboard.press('Enter');
  await action(page, 'Start Solo').focus();
  await page.keyboard.press('Enter');
  await action(page, '1.0x').focus();
  await page.keyboard.press('Tab');
  await expect(regionAction(page, 1)).toBeFocused();
  await expect(regionAction(page, 1)).not.toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Enter');
  await expect(regionAction(page, 1, true)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(regionAction(page, 2)).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(regionAction(page, 3)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(finished(page)).toBeVisible();

  await action(page, 'Back to artwork').press('Enter');
  await action(page, 'Start Studio').press('Enter');
  await regionAction(page, 1).press('Space');
  await expect(regionAction(page, 1, true)).toBeFocused();
  await action(page, 'Color 2, 1 remaining').press('Enter');
  await regionAction(page, 1, true).press('Enter');
  await expect(mask(page)).toHaveAttribute('fill', '#CC8844');
  await expect(progress(page)).toHaveText('1/3');

  await action(page, 'Back to artwork').press('Enter');
  await page.clock.install();
  await action(page, 'Start Smart Duel').press('Enter');
  await regionAction(page, 2).press('Space');
  await expect(page.getByRole('status')).toHaveText('Wrong number · −5 points');
  await expect(progress(page)).toHaveText('0/3');
  await regionAction(page, 1).press('Enter');
  await regionAction(page, 1, true).press('Space');
  await expect(page.getByTestId('player-score')).toHaveText('5');
  await expect(progress(page)).toHaveText('1/3');
});

test('CD-04: palette dialog contains keyboard focus, names controls and restores focus', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Keyboard navigation is viewport independent');
  await openSample(page, false);
  await action(page, 'Start Studio').click();
  await page.locator('#duel-palette-grid-btn').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(custom(page)).toBeFocused();
  await expect(page.locator('label', { has: custom(page) })).not.toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Tab');
  const all = page.locator('#duel-palette-grid-btn');
  await expect(all).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Pick a color' });
  const close = dialog.getByRole('button', { name: 'Close palette' });
  const last = dialog.getByRole('button', { name: 'Color 3, 1 remaining' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await expect(dialog).toMatchAriaSnapshot(`
    - dialog "Pick a color":
      - heading "Pick a color"
      - paragraph: Tap the number on the canvas anytime to switch instantly
      - button "Close palette"
      - button "Color 1, 1 remaining" [pressed]
      - button "Color 2, 1 remaining"
      - button "Color 3, 1 remaining"
  `);
  expect((await new AxeBuilder({ page }).include('#full-palette').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await last.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(all).toBeFocused();
  await expect(action(page, 'Color 3, 1 remaining')).toHaveAttribute('aria-pressed', 'true');
  await all.press('Enter');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(all).toBeFocused();
});

test('CD-05: compact and expanded swatches and palette help meet text contrast', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  await openSample(page, touch);
  await choose(action(page, 'Start Solo'), touch);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const layout of ['bar', 'grid'] as const) {
      if (layout === 'grid') await choose(page.locator('#duel-palette-grid-btn'), touch);
      for (const number of [1, 2, 3]) {
        const swatch = page.locator(`#palette-${layout === 'grid' ? 'grid-' : ''}color-${number}`);
        expect.soft(await contrast(swatch.getByText(String(number), { exact: true }).first()), `${colorScheme} ${layout} color ${number}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect.soft(await contrast(page.getByText(/Tap the number on the canvas/)), `${colorScheme} sheet help`).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press('Escape');
    if (await page.locator('#palette-grid-color-1').isVisible()) await page.locator('#palette-grid-color-1').click();
  }
});

function contrast(text: Locator) {
  return text.evaluate((element) => {
    const luminance = (color: string) => {
      const channels = color.match(/[\d.]+/g)!.slice(0, 3).map((value) => {
        const channel = Number(value) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    let surface: Element | null = element;
    while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
    if (!surface) throw new Error('No painted background');
    const levels = [luminance(getComputedStyle(element).color), luminance(getComputedStyle(surface).backgroundColor)];
    return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
  });
}

test('CD-06: every navigation button and label reflows at 320px and 200% text', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/');
  for (const rootSize of ['100%', '200%']) {
    await page.locator('html').evaluate((element, size) => { element.style.fontSize = size; }, rootSize);
    for (const label of ['Gallery', 'Arena', 'Daily', 'Album']) {
      const button = action(page, label);
      const box = await button.evaluate((element) => {
        const range = document.createRange();
        range.selectNode(element.lastChild!);
        const text = range.getBoundingClientRect();
        const button = element.getBoundingClientRect();
        return { left: Math.min(text.left, button.left), right: Math.max(text.right, button.right), viewport: document.documentElement.clientWidth };
      });
      expect.soft(box.left, `${label} at ${rootSize}`).toBeGreaterThanOrEqual(0);
      expect.soft(box.right, `${label} at ${rootSize}`).toBeLessThanOrEqual(box.viewport);
      if (box.left >= 0 && box.right <= box.viewport) {
        await choose(button, touch);
        await expect(button).toHaveAttribute('aria-current', 'page');
      }
    }
    expect.soft(await page.evaluate(() => ({ x: window.scrollX, width: document.documentElement.scrollWidth }))).toEqual({ x: 0, width: 320 });
  }
});

async function expectFocusPixels(page: Page, region: Locator) {
  await expect(region).toBeFocused();
  const ring = page.locator('.canvas-focus-marker circle').last();
  await expect(ring).toBeVisible();
  await expect.poll(() => ring.evaluate((circle) => {
    const box = circle.getBoundingClientRect();
    return box.left - 3 >= 0 && box.right + 3 <= innerWidth && box.top - 3 >= 0 && box.bottom + 3 <= innerHeight;
  }), { message: 'The focus ring should be inside the browser viewport', timeout: 1500 }).toBe(true);
  const points = await ring.evaluate((circle: SVGCircleElement) => {
    const box = circle.getBoundingClientRect();
    const board = circle.ownerSVGElement!.getBoundingClientRect();
    return {
      insideBoard: box.left - 3 >= board.left && box.right + 3 <= board.right && box.top - 3 >= board.top && box.bottom + 3 <= board.bottom,
      pixels: [[box.left, (box.top + box.bottom) / 2], [box.right, (box.top + box.bottom) / 2],
        [(box.left + box.right) / 2, box.top], [(box.left + box.right) / 2, box.bottom]],
    };
  });
  expect(points.insideBoard).toBe(true);
  const screenshot = (await page.screenshot({ scale: 'css' })).toString('base64');
  const visible = await page.evaluate(async ({ screenshot, pixels }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${screenshot}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    context.drawImage(image, 0, 0);
    return pixels.every(([x, y]) => {
      const { data } = context.getImageData(Math.floor(x) - 1, Math.floor(y) - 1, 3, 3);
      return data.some((channel, index) => index % 4 === 0 && channel === 38 && data[index + 1] === 85 && data[index + 2] === 141);
    });
  }, { screenshot, pixels: points.pixels });
  expect(visible).toBe(true);
}

test('CD-11: zoomed keyboard focus reveals the region and a rendered indicator', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Keyboard navigation is viewport independent');
  await openSample(page, false);
  await action(page, 'Start Solo').click();
  await action(page, '1.0x').press('Enter');
  await action(page, '1.8x').press('Enter');
  await expect(action(page, '4.0x')).toBeFocused();
  await page.keyboard.press('Tab');
  await expectFocusPixels(page, regionAction(page, 1));
  await expect(progress(page)).toHaveText('0/3');
  await page.keyboard.press('Enter');
  await expect(progress(page)).toHaveText('1/3');
  await page.keyboard.press('Tab');
  await expectFocusPixels(page, regionAction(page, 2));
  await expect(progress(page)).toHaveText('1/3');
  await page.keyboard.press('Space');
  await expect(progress(page)).toHaveText('2/3');
  await page.keyboard.press('Shift+Tab');
  await expectFocusPixels(page, regionAction(page, 1, true));

  const board = page.locator('.canvas-board');
  const beforePan = await board.getAttribute('viewBox');
  const { x, y, width, height } = (await board.boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 215, y + height / 2 - 175, { steps: 8 });
  await page.mouse.up();
  await expect(board).not.toHaveAttribute('viewBox', beforePan!);
  await action(page, '4.0x').focus();
  await page.keyboard.press('Tab');
  await expectFocusPixels(page, regionAction(page, 1, true));
  await page.keyboard.press('Tab');
  await expectFocusPixels(page, regionAction(page, 2, true));
  await page.keyboard.press('Shift+Tab');
  await expectFocusPixels(page, regionAction(page, 1, true));
  await expect(progress(page)).toHaveText('2/3');

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expectFocusPixels(page, regionAction(page, 3));
  await board.evaluate((element) => element.addEventListener('mousedown', (event) => event.preventDefault(), { once: true }));
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + 8, y + height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(regionAction(page, 3)).toBeFocused();
  await expect(page.locator('.canvas-focus-marker')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expectFocusPixels(page, regionAction(page, 3));
  await expect(progress(page)).toHaveText('2/3');
  await page.keyboard.press('Space');
  await expect(finished(page)).toBeVisible();
});

for (const viewport of [{ width: 568, height: 320 }, { width: 320, height: 400 }]) {
  test(`CD-11: reverse Tab and reveal-only Space at ${viewport.width}x${viewport.height}`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    await page.setViewportSize(viewport);
    await openSample(page, touch);
    await choose(action(page, 'Start Smart Duel'), touch);
    await action(page, 'Zoom in').focus();
    await page.keyboard.press('Tab');
    await expect(action(page, '1.0x')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(action(page, '4.0x')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(regionAction(page, 1)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(regionAction(page, 2)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expectFocusPixels(page, regionAction(page, 1));

    const ring = page.locator('.canvas-focus-marker');
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await ring.evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThan(viewport.height);
    const score = page.getByTestId('player-score');
    const before = await storedAttempt(page, 'smart-duel');
    await page.keyboard.press('Space');
    await expectFocusPixels(page, regionAction(page, 1));
    await expect(progress(page)).toHaveText('0/3');
    await expect(score).toHaveText('0');
    expect(await storedAttempt(page, 'smart-duel')).toEqual(before);
    await page.keyboard.press('Space');
    await expect(progress(page)).toHaveText('1/3');
    await expect(score).toHaveText('10');
    expect(await storedAttempt(page, 'smart-duel')).toEqual({ regionIds: [packageId], customColors: {} });
  });
}

async function expectContained(target: Locator, parent: string) {
  await target.scrollIntoViewIfNeeded();
  const fits = await target.evaluate((element, selector) => {
    const target = element.getBoundingClientRect();
    const bounds = element.closest(selector)!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    const left = Math.min(target.left, text.width ? text.left : target.left);
    const right = Math.max(target.right, text.width ? text.right : target.right);
    return left >= Math.max(0, bounds.left) - 1 && right <= Math.min(innerWidth, bounds.right) + 1 &&
      target.top >= Math.max(0, bounds.top) - 1 && target.bottom <= Math.min(innerHeight, bounds.bottom) + 1 &&
      (!text.width || (text.top >= bounds.top - 1 && text.bottom <= bounds.bottom + 1));
  }, parent);
  expect(fits, `${target} should fit within ${parent} and the viewport`).toBe(true);
}

test('CD-15: Gallery and Album title text fits beside the arrow at 320px and 200%', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  const title = 'QA Composition GoldenLongUnbrokenArtworkTitle';
  await page.setViewportSize({ width: 320, height: 780 });
  await page.route('**/api/v1/catalog', (route) => route.fulfill({ json: { ...sample, artworks: [
    { ...pack, title }, ...sample.artworks.slice(1),
  ] } }));
  await page.goto('/');
  await page.locator('html').evaluate((element) => { element.style.fontSize = '200%'; });
  async function checkCards() {
    for (const label of await page.locator('.card-label').all()) {
      const heading = label.getByRole('heading');
      await expectContained(heading, '.art-card');
      await expectContained(label.locator('svg'), '.art-card');
      expect(await heading.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const arrow = element.closest('.card-label')!.querySelector('svg')!.getBoundingClientRect();
        return Array.from(range.getClientRects()).every((line) => line.right <= arrow.left - 1);
      })).toBe(true);
    }
  }
  await expect(page.locator('.art-card')).toHaveCount(sample.artworks.length);
  await checkCards();
  await page.evaluate(() => window.scrollTo(0, 0));
  await info.attach('gallery-200-percent', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  await choose(page.locator('.art-card').filter({ hasText: title }), touch);
  await choose(action(page, 'Start Solo'), touch);
  await mask(page).scrollIntoViewIfNeeded();
  await tapRegion(page, 0, touch);
  await choose(action(page, 'Album'), touch);
  await expect(page.locator('.art-card')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await checkCards();
  await info.attach('album-200-percent', { body: await page.screenshot(), contentType: 'image/png' });
});

test('Daily resumes separately, records completion once, and starts the next artwork after a retry', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  const [composition, easy] = sample.artworks;
  const capture = async (name: string) => info.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  const activity = (label: string) => page.locator('.progress-panel dl > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd');
  await page.clock.setFixedTime(new Date('2026-12-31T16:59:59Z'));
  await page.goto('/app/daily');
  await expect(page.locator('main time')).toHaveText('2026-12-31');
  await expect(page.getByRole('heading', { name: composition.title })).toBeVisible();
  await capture('daily-before');
  await choose(action(page, 'Start Daily'), touch);
  await tapRegion(page, 0, touch);
  await expect(progress(page)).toHaveText('1/3');
  await page.reload();
  await choose(action(page, 'Resume Daily'), touch);
  await expect(mask(page)).toHaveAttribute('fill', 'transparent');
  await expect(progress(page)).toHaveText('1/3');
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'color-duel:return:v1') {
        Storage.prototype.setItem = write;
        throw new DOMException('Activity write blocked', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    };
  });
  for (const index of [1, 2]) {
    await choose(action(page, `Color ${index + 1}, 1 remaining`), touch);
    await tapRegion(page, index, touch);
  }
  await expect(page.getByRole('heading', { name: 'Picture complete!' })).toBeVisible();
  await expect(page.getByText(easy.title, { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Activity not saved');
  await choose(action(page, 'Retry activity save'), touch);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await capture('daily-complete-next');
  const unavailable = `**${easy.manifest}`;
  await page.route(unavailable, (route) => route.fulfill({ status: 503 }));
  await choose(action(page, 'Start next Solo'), touch);
  await expect(page.getByRole('alert')).toContainText('Couldn’t open this artwork');
  await expect(page.getByRole('heading', { name: 'Picture complete!' })).toBeVisible();
  await page.unroute(unavailable);
  await choose(action(page, 'Retry artwork'), touch);
  await expect(page.getByRole('heading', { name: easy.title })).toBeVisible();
  await expect(progress(page)).toHaveText('0/60');
  await capture('second-start');
  await choose(action(page, 'Album'), touch);
  await expect(page.getByRole('heading', { name: 'No saved artwork yet' })).toBeVisible();
  await choose(action(page, 'Daily'), touch);
  await expect(activity('Daily streak')).toHaveText('1 day');
  await expect(activity('Pictures completed')).toHaveText('1');
  await expect(activity('Next artwork starts')).toHaveText('1');
  await choose(action(page, 'View Daily picture'), touch);
  await expect(finished(page)).toBeVisible();
  await choose(action(page, 'Back to Daily'), touch);
  await expect(activity('Pictures completed')).toHaveText('1');
  await page.clock.setFixedTime(new Date('2026-12-31T17:00:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('main time')).toHaveText('2027-01-01');
  await expect(page.getByRole('heading', { name: easy.title })).toBeVisible();
  await expect(action(page, 'Start Daily')).toBeVisible();
  await expect(activity('Daily streak')).toHaveText('1 day');
});

for (const failure of ['paint', 'activity'] as const) {
  test(`CD-16: Daily recovers a final ${failure} write failure after reload`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    const activity = (label: string) => page.locator('.progress-panel dl > div')
      .filter({ has: page.getByText(label, { exact: true }) }).locator('dd');
    const fill = async (index: number) => {
      await choose(action(page, `Color ${index + 1}, 1 remaining`), touch);
      await mask(page, probes[index].id).scrollIntoViewIfNeeded();
      await tapRegion(page, index, touch);
    };
    await page.clock.setFixedTime(new Date('2026-12-31T16:59:59Z'));
    await page.goto('/app/daily');
    await choose(action(page, 'Start Daily'), touch);
    await fill(0);
    await fill(1);
    await expect(progress(page)).toHaveText('2/3');
    await page.evaluate((target) => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (target === 'paint' ? key.startsWith('color-duel:daily:') : key === 'color-duel:return:v1') {
          throw new DOMException('Final write blocked', 'QuotaExceededError');
        }
        return write.call(this, key, value);
      };
    }, failure);
    await fill(2);
    await expect(page.getByRole('heading', { name: 'Picture complete!' })).toBeVisible();
    if (failure === 'paint') {
      await expect(action(page, 'Retry save')).toBeVisible();
      await choose(action(page, 'Back to Daily'), touch);
      await expect(action(page, 'Resume Daily')).toBeVisible();
    } else {
      await expect(page.getByRole('alert')).toContainText('Activity not saved');
    }
    await page.reload();

    if (failure === 'paint') {
      await expect(action(page, 'View Daily picture')).toHaveCount(0);
      await expect(activity('Daily streak')).toHaveText('0 days');
      await expect(activity('Pictures completed')).toHaveText('0');
      await choose(action(page, 'Resume Daily'), touch);
      await expect(progress(page)).toHaveText('2/3');
      await fill(2);
      await choose(action(page, 'Back to Daily'), touch);
    }
    await expect(activity('Daily streak')).toHaveText('1 day');
    await expect(activity('Pictures completed')).toHaveText('1');
    await choose(action(page, 'View Daily picture'), touch);
    await expect(progress(page)).toHaveText('3/3');
    await expect(finished(page)).toBeVisible();
    await choose(action(page, 'Back to Daily'), touch);
    await page.reload();
    await expect(activity('Daily streak')).toHaveText('1 day');
    await expect(activity('Pictures completed')).toHaveText('1');
  });
}

for (const entry of sample.artworks.slice(1)) {
  test(`Studio catalog plays ${entry.id} in Solo, Studio and fresh Duel`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    await page.goto('/');
    const card = page.locator('.art-card').filter({ has: page.getByRole('heading', { name: entry.title }) });
    await expect(card).toContainText(entry.difficulty);
    await expect.poll(() => card.locator('img').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    await choose(card, touch);
    for (const mode of ['Solo', 'Studio', 'Smart Duel']) {
      await choose(action(page, `Start ${mode}`), touch);
      await expect(progress(page)).toHaveText(`0/${entry.regionCount}`);
      if (mode === 'Smart Duel') await expect(page.getByTestId('player-score')).toHaveText('0');
      await page.locator('.canvas-board').scrollIntoViewIfNeeded();
      const point = await page.evaluate((isStudio) => {
        const selected = document.querySelector('.palette-panel button[id^="palette-color-"][aria-pressed="true"]')?.id.split('-').at(-1);
        const candidates = [...document.querySelectorAll<SVGPathElement>('path.canvas-region')]
          .filter((element) => isStudio || element.getAttribute('aria-label')?.includes(`color ${selected},`));
        for (const element of candidates) {
          const rect = element.getBoundingClientRect();
          for (const across of [.45, .3, .65, .15, .85]) {
            for (const down of [.45, .3, .65, .15, .85]) {
              const x = rect.x + rect.width * across, y = rect.y + rect.height * down;
              if (document.elementFromPoint(x, y) === element) return { id: element.id, x, y };
            }
          }
        }
        return null;
      }, mode === 'Studio');
      if (!point) throw new Error(`No visible region matching the initial palette for ${entry.id} ${mode}`);
      if (touch) await page.touchscreen.tap(point.x, point.y);
      else await page.mouse.click(point.x, point.y);
      await expect(progress(page)).toHaveText(`1/${entry.regionCount}`);
      if (mode === 'Solo') {
        await expect(page.locator(`#${point.id}`)).toHaveAttribute('fill', 'transparent');
        if (entry.id === 'qa-easy') {
          await expect(page.locator('svg defs linearGradient[id*="-source-"]')).toHaveCount(1);
          await expect(page.locator('svg defs radialGradient[id*="-source-"]')).toHaveCount(1);
          await expect(page.locator('svg path[fill="none"][stroke="#29383E"][stroke-width="3"]')).toBeVisible();
        }
        await info.attach(`${entry.id}-first-fill`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      } else if (mode === 'Smart Duel') await expect(page.getByTestId('player-score')).toHaveText('10');
      await choose(action(page, 'Back to artwork'), touch);
    }
  });
}

for (const rootSize of ['100%', '200%']) {
  test(`CD-12: artwork preview and Studio controls fit at 320px and ${rootSize} text`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    await page.setViewportSize({ width: 320, height: 780 });
    await openSample(page, touch);
    await page.locator('html').evaluate((element, size) => { element.style.fontSize = size; }, rootSize);

    const preview = page.locator('.preview');
    await expectContained(preview.getByRole('heading', { name: packTitle }), '.preview');
    await expectContained(page.locator('.preview-art img'), '.preview-art');
    for (const name of ['Start Solo', 'Start Studio', 'Start Smart Duel']) await expectContained(action(page, name), '.preview');
    await choose(action(page, 'Start Studio'), touch);
    await expectContained(page.locator('.play-header').getByRole('heading', { name: packTitle }), '.play-header');
    await expect(progress(page)).toHaveText('0/3');
    await expectContained(progress(page), '.play-header');
    const tools = ['Locate nearest polygon with selected color', 'Zoom out', 'Reset to full view', 'Zoom in'];
    for (const name of [...tools, '1.0x']) await expectContained(action(page, name), '.canvas-stage > div');
    await choose(action(page, 'Locate nearest polygon with selected color'), touch);
    for (const name of [...tools, '2.2x']) await expectContained(action(page, name), '.canvas-stage > div');
    await choose(action(page, 'Reset to full view'), touch);
    await expect(action(page, '1.0x')).toBeVisible();

    for (const control of [custom(page), action(page, 'All'), action(page, 'Hint 1')]) await expectContained(control, '.palette-panel');
    const swatch = action(page, 'Color 1, 1 remaining');
    await expectContained(swatch, '.palette-panel [class*="overflow-x-auto"]');
    expect(await swatch.evaluate((element) => element.parentElement!.clientWidth / element.getBoundingClientRect().width)).toBeGreaterThan(2);
    await choose(action(page, 'All'), touch);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await choose(dialog.getByRole('button', { name: 'Color 2, 1 remaining' }), touch);
    await expect(swatch).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => ({ x: window.scrollX, width: document.documentElement.scrollWidth }))).toEqual({ x: 0, width: 320 });
  });

  for (const mode of ['Solo', 'Studio']) {
    test(`CD-14: Gallery and ${mode} completion headings fit at 320px and ${rootSize} text`, async ({ page }, info) => {
      const touch = info.project.name === 'touch';
      await page.setViewportSize({ width: 320, height: 780 });
      await page.goto('/');
      await page.locator('html').evaluate((element, size) => { element.style.fontSize = size; }, rootSize);
      const expectPageWidth = async () => {
        expect(await page.evaluate(() => ({ x: window.scrollX, width: document.documentElement.scrollWidth }))).toEqual({ x: 0, width: 320 });
      };
      await expectContained(page.locator('.hero h1'), '.hero');
      await expectPageWidth();
      await choose(page.getByRole('button', { name: new RegExp(packTitle) }), touch);
      await choose(action(page, `Start ${mode}`), touch);
      for (const [index, probe] of probes.entries()) {
        if (mode === 'Solo') await choose(action(page, `Color ${index + 1}, 1 remaining`), touch);
        await mask(page, probe.id).scrollIntoViewIfNeeded();
        await tapRegion(page, index, touch);
      }
      for (const view of ['Round finished', 'Your album']) {
        await expect(page.locator('.result-panel .eyebrow')).toHaveText(view);
        await expectContained(page.getByRole('heading', { name: 'Picture complete!' }), '.result-panel');
        await expectPageWidth();
        await expect(finished(page)).toBeVisible();
        if (view === 'Round finished') {
          await choose(action(page, 'Back to artwork'), touch);
          await choose(action(page, `View finished ${mode}`), touch);
        }
      }
    });
  }
}

for (const height of [360, 400, 780]) {
  test(`CD-13: Studio board stays playable at 320x${height} and 200% text`, async ({ page }, info) => {
    const touch = info.project.name === 'touch';
    await page.setViewportSize({ width: 320, height });
    await openSample(page, touch);
    await page.locator('html').evaluate((element) => { element.style.fontSize = '200%'; });
    await choose(action(page, 'Start Studio'), touch);
    const board = page.locator('.canvas-board');
    const expectBoard = async (zoom: string, zoomed = false) => {
      await expect(action(page, zoom)).toBeVisible();
      if (zoomed) expect(await board.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(150);
      await board.scrollIntoViewIfNeeded();
      await expect(board).toBeInViewport({ ratio: 0.98 });
    };
    await expectBoard('1.0x');
    await choose(action(page, 'Locate nearest polygon with selected color'), touch);
    await expectBoard('2.2x', true);
    await tapRegion(page, 0, touch);
    await expect(progress(page)).toHaveText('1/3');
    await choose(action(page, 'Reset to full view'), touch);
    await expectBoard('1.0x');
    await choose(action(page, 'Zoom in'), touch);
    await expectBoard('1.8x', true);
    await tapRegion(page, 2, touch);
    await expect(progress(page)).toHaveText('2/3');
  });
}

test('CD-07: Hint is static for reduced motion and stops on its own otherwise', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSample(page, touch);
  await choose(action(page, 'Start Solo'), touch);
  await choose(page.locator('#duel-hint-btn'), touch);
  await expect(mask(page)).toHaveAttribute('fill', '#FEF08A');
  await expect.soft(mask(page)).toHaveCSS('animation-name', 'none', { timeout: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(mask(page)).not.toHaveCSS('animation-name', 'none');
  await expect.soft(mask(page)).not.toHaveCSS('animation-iteration-count', 'infinite', { timeout: 800 });
  await expect.poll(() => mask(page).evaluate((element) => element.getAnimations().some((animation) => animation.playState === 'running')), { timeout: 5000 }).toBe(false);
  await expect(mask(page)).toHaveAttribute('fill', '#FEF08A');
  await expect(progress(page)).toHaveText('0/3');
});

test('CD-09: authored edges have rendered gaps and solid contours at fit and zoom before and after paint', async ({ page }, info) => {
  const touch = info.project.name === 'touch';
  await openSample(page, touch);
  await choose(action(page, 'Start Studio'), touch);
  const canvas = page.locator('.canvas-stage svg').filter({ has: mask(page, probes[1].id) });
  const dashed = canvas.locator(`path[d="${geometry.edges.find(({ id }) => id === 'e-0003')!.d}"]`).last();
  const solid = canvas.locator(`path[d="${geometry.edges.find(({ id }) => id === 'e-0002')!.d}"]`).last();
  const region = mask(page, probes[1].id);
  for (const painted of [false, true]) {
    if (painted) {
      await custom(page).fill('#abcd12');
      await tapRegion(page, 1, touch);
      await expect(region).toHaveAttribute('fill', '#abcd12');
    }
    expect.soft(await region.evaluate((element) => getComputedStyle(element).stroke)).toBe('none');
    expect.soft(await dashed.evaluate((element) => getComputedStyle(element).strokeDasharray)).toBe('3px, 2.2px');
    expect.soft(await dashed.evaluate((element) => getComputedStyle(element).strokeWidth)).toBe('0.85px');
    expect.soft(await solid.count()).toBe(1);
    if (await solid.count()) {
      expect.soft(await solid.evaluate((element) => getComputedStyle(element).stroke)).toBe('rgb(41, 56, 62)');
      expect.soft(await solid.evaluate((element) => getComputedStyle(element).strokeDasharray)).toBe('none');
    }
    for (const zoom of [false, true]) {
      if (zoom) {
        const anchor = await region.evaluate((element: SVGPathElement) => {
          const { x, y } = new DOMPoint(82, 285).matrixTransform(element.getScreenCTM()!);
          return { x, y };
        });
        await page.mouse.move(anchor.x, anchor.y);
        await page.mouse.wheel(0, -300);
        await expect(action(page, '1.8x')).toBeVisible();
      }
      const visible = (await canvas.screenshot({ animations: 'disabled' })).toString('base64');
      await dashed.evaluate((element: SVGPathElement) => { element.style.visibility = 'hidden'; });
      const bare = (await canvas.screenshot({ animations: 'disabled' })).toString('base64');
      await dashed.evaluate((element: SVGPathElement) => { element.style.removeProperty('visibility'); });
      const pixels = await canvas.evaluate(async (element: SVGSVGElement, { screenshots, painted }) => {
        const decode = async (data: string) => {
          const raster = new Image();
          raster.src = `data:image/png;base64,${data}`;
          await raster.decode();
          const buffer = new OffscreenCanvas(raster.width, raster.height);
          const context = buffer.getContext('2d')!;
          context.drawImage(raster, 0, 0);
          return context.getImageData(0, 0, raster.width, raster.height);
        };
        const [edge, background] = await Promise.all(screenshots.map(decode));
        const rect = element.getBoundingClientRect();
        const matrix = element.querySelector<SVGPathElement>('#region-r-00002')!.getScreenCTM()!;
        const point = (x: number, y: number) => {
          const screen = new DOMPoint(x, y).matrixTransform(matrix);
          return { x: screen.x - Math.floor(rect.x), y: screen.y - Math.floor(rect.y) };
        };
        const colorAt = (image: ImageData, x: number, y: number) => {
          if (x < 0 || x >= image.width || y < 0 || y >= image.height) throw new Error(`Edge outside screenshot: ${x},${y}`);
          const start = (y * image.width + x) * 4;
          return image.data.slice(start, start + 3);
        };
        const shade = (color: Uint8ClampedArray) => (color[0] + color[1] + color[2]) / 3;
        const left = point(40, 237);
        const bottom = point(40, 283);
        const line = Array.from({ length: Math.floor(bottom.y) - Math.ceil(left.y) }, (_, index) => {
          const y = Math.ceil(left.y) + index;
          const across = [-1, 0, 1].map((offset) => {
            const x = Math.floor(left.x) + offset;
            const visible = colorAt(edge, x, y);
            const underlying = colorAt(background, x, y);
            return { change: Math.max(...Array.from(visible, (channel, index) => Math.abs(channel - underlying[index]))), lightness: shade(visible) };
          });
          return { change: Math.max(...across.map(({ change }) => change)), lightness: Math.min(...across.map(({ lightness }) => lightness)) };
        });
        const start = point(55, 290);
        const end = point(115, 290);
        const contour = Array.from({ length: Math.floor(end.x) - Math.ceil(start.x) }, (_, index) => {
          const x = Math.ceil(start.x) + index;
          return Math.min(...[-1, 0, 1].map((offset) => shade(colorAt(edge, x, Math.floor(start.y) + offset))));
        });
        return {
          gaps: line.filter(({ change, lightness }) => change < 9 && (painted || lightness > 200)).length,
          marks: line.filter(({ change }) => change > 20).length,
          lightestContour: Math.max(...contour),
        };
      }, { screenshots: [visible, bare], painted });
      const state = `${painted ? 'painted' : 'unpainted'}, ${zoom ? 'zoom' : 'fit'}`;
      expect.soft(pixels.gaps, state).toBeGreaterThan(4);
      expect.soft(pixels.marks, state).toBeGreaterThan(4);
      expect.soft(pixels.lightestContour, state).toBeLessThan(125);
      if (zoom) await choose(action(page, 'Reset to full view'), touch);
    }
  }
});
