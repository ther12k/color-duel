import { expect, test } from 'bun:test';
import { catalogSchema } from '../contracts/pack';
import catalog from '../public/artworks/catalog.json';
import { dailyArtwork, jakartaDay } from '../src/game/daily';
import { advanceProgress, readDeviceProgress, streaks, type ProgressEvent } from '../src/platform/deviceProgress';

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
  const complete = (dailyDay: string): ProgressEvent => ({ type: 'complete', artwork: 'sample', dailyDay });
  const result = ['2026-12-31', '2027-01-01', '2027-01-01', '2027-01-03'].map(complete).reduce(advanceProgress, readDeviceProgress());
  expect(result.dailyDays).toEqual(['2026-12-31', '2027-01-01', '2027-01-03']);
  expect(streaks(result, '2027-01-02')).toEqual({ current: 2, best: 2 });
  expect(streaks(result, '2027-01-03')).toEqual({ current: 1, best: 2 });
  expect(streaks(result, '2027-01-05')).toEqual({ current: 0, best: 2 });
});
