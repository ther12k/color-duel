import { expect, test } from 'bun:test';
import { catalogSchema } from '../contracts/pack';
import catalog from '../public/artworks/catalog.json';
import { dailyArtwork, jakartaDay } from '../src/game/daily';
import { savePlayerAttempt } from '../src/platform/album';
import { advanceProgress, progressKey, readDeviceProgress, saveProgressEvents, streaks, type ProgressEvent } from '../src/platform/deviceProgress';
import type { Artwork } from '../src/types/game';

test('Daily rotates the short real packs at Jakarta midnight, independent of catalog order', () => {
  const { artworks } = catalogSchema.parse(catalog);
  const before = jakartaDay(new Date('2026-12-31T16:59:59Z'));
  const after = jakartaDay(new Date('2026-12-31T17:00:00Z'));
  expect([before, after]).toEqual(['2026-12-31', '2027-01-01']);
  expect(dailyArtwork(artworks, before)?.id).toBe('qa-composition');
  expect(dailyArtwork(artworks, after)?.id).toBe('qa-easy');
  expect(dailyArtwork([...artworks].reverse(), after)).toEqual(dailyArtwork(artworks, after));
  expect(dailyArtwork([], after)).toBeUndefined();
  const large = artworks.find(({ id }) => id === 'studio-treehouse')!;
  expect(dailyArtwork([large], after)).toBe(large);
});

test('only a fresh, different artwork consumes a completion’s second-start opportunity', () => {
  const start = (artwork: string, fresh = true): ProgressEvent => ({ type: 'start', artwork, day: '2027-01-01', fresh });
  const complete: ProgressEvent = { type: 'complete', artwork: 'sample' };
  const run = [start('sample'), complete, start('sample'), start('next', false), start('next'), start('third'), complete];
  const result = run.reduce(advanceProgress, readDeviceProgress());
  expect(result).toMatchObject({ completions: 2, secondStarts: 1, completedArtworks: ['sample'],
    playDays: ['2027-01-01'], dailyDays: [], pendingArtwork: 'sample' });
});

test('Daily days are credited once, continue through yesterday, and expire after a missed day', () => {
  const complete = (dailyDay: string): ProgressEvent => ({ type: 'daily-complete', artwork: 'sample', dailyDay, countsForStreak: true });
  const result = ['2026-12-31', '2027-01-01', '2027-01-01', '2027-01-03'].map(complete).reduce(advanceProgress, readDeviceProgress());
  expect(result.dailyDays).toEqual(['2026-12-31', '2027-01-01', '2027-01-03']);
  expect(result.completions).toBe(3);
  expect(streaks(result, '2027-01-02')).toEqual({ current: 2, best: 2 });
  expect(streaks(result, '2027-01-03')).toEqual({ current: 1, best: 2 });
  expect(streaks(result, '2027-01-05')).toEqual({ current: 0, best: 2 });
});

const date = '2026-12-31';
const artwork = { id: 'sample', contentVersion: '1.0.0', contentHash: 'sha256:sample', regions: [{ id: 'first' }, { id: 'last' }] } as Artwork;

function withStorage(run: (storage: Storage, block: (key?: string) => void) => void) {
  const snapshot = new Map<string, string>();
  let blocked: string | undefined;
  const storage: Storage = {
    get length() { return snapshot.size; },
    key: (index) => [...snapshot.keys()][index] ?? null,
    getItem: (key) => snapshot.get(key) ?? null,
    setItem(key, value) {
      if (key === blocked) throw new DOMException('Storage blocked', 'QuotaExceededError');
      snapshot.set(key, value);
    },
    removeItem: (key) => { snapshot.delete(key); },
    clear: () => { snapshot.clear(); },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  try { run(storage, (key) => { blocked = key; }); }
  finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
}

const saveDaily = (complete: boolean, countsForStreak = true) => savePlayerAttempt(artwork, 'solo', {
  regionIds: complete ? ['first', 'last'] : ['first'], customColors: {},
}, false, date, countsForStreak);

// An empty event batch is the same recovery path as a fresh page with no retry queue.
test('failed final Daily paint leaves the previous draft and no credit', () => withStorage((storage, block) => {
  expect(saveDaily(false)).toBe('draft');
  const paintKey = storage.key(0)!;
  const draft = storage.getItem(paintKey);
  block(paintKey);
  expect(saveDaily(true)).toBe(false);
  block();
  expect(storage.getItem(paintKey)).toBe(draft);
  expect(saveProgressEvents([])).toMatchObject({ completions: 0, dailyDays: [] });
  expect(saveDaily(true)).toBe('finished');
  expect(saveProgressEvents([])).toMatchObject({ completions: 1, dailyDays: [date] });
}));

test('a saved Daily with failed activity recovers once without the retry queue', () => withStorage((storage, block) => {
  expect(saveDaily(true)).toBe('finished');
  const paintKey = storage.key(0)!;
  const image = storage.getItem(paintKey);
  block(progressKey);
  expect(saveProgressEvents([{ type: 'daily-saved', dailyDay: date }])).toBeUndefined();
  expect(readDeviceProgress()).toMatchObject({ completions: 0, dailyDays: [] });
  block();
  const recovered = saveProgressEvents([])!;
  expect(recovered).toMatchObject({ completions: 1, dailyDays: [date], pendingArtwork: artwork.id });
  expect(streaks(recovered, '2027-01-01')).toEqual({ current: 1, best: 1 });
  expect(saveProgressEvents([])).toEqual(recovered);
  expect(storage.getItem(paintKey)).toBe(image);
}));

test('retrying Daily activity in the same batch as the next fresh start preserves their order', () => withStorage(() => {
  expect(saveDaily(true)).toBe('finished');
  const recovered = saveProgressEvents([
    { type: 'daily-saved', dailyDay: date },
    { type: 'start', artwork: 'next', day: date, fresh: true },
    { type: 'daily-saved', dailyDay: date },
  ]);
  expect(recovered).toMatchObject({ completions: 1, dailyDays: [date], secondStarts: 1, pendingArtwork: null });
}));

test('a Daily finished after rollover recovers a picture completion but no streak', () => withStorage(() => {
  expect(saveDaily(true, false)).toBe('finished');
  const recovered = saveProgressEvents([])!;
  expect(recovered).toMatchObject({ completions: 1, dailyDays: [] });
  expect(saveProgressEvents([])).toEqual(recovered);
}));
