import { z } from 'zod';
import { dayIndex } from '../game/daily';
import { readDailyReceipts } from './album';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) =>
  Number.isFinite(dayIndex(value)) && new Date(value).toISOString().slice(0, 10) === value);
const artId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const counter = z.number().int().nonnegative();
const progressSchema = z.object({
  completions: counter, secondStarts: counter, completedArtworks: z.array(artId),
  dailyDays: z.array(day), lateDailyDays: z.array(day).optional(), playDays: z.array(day), pendingArtwork: artId.nullable(),
});

export type DeviceProgress = z.infer<typeof progressSchema>;
type PlayEvent =
  | { type: 'start'; artwork: string; day: string; fresh: boolean }
  | { type: 'complete'; artwork: string };
export type ActivityEvent = PlayEvent | { type: 'daily-saved'; dailyDay: string };
export type ProgressEvent = PlayEvent | { type: 'daily-complete'; artwork: string; dailyDay: string; countsForStreak: boolean };

export const progressKey = 'color-duel:return:v1';
const emptyProgress: DeviceProgress = {
  completions: 0, secondStarts: 0, completedArtworks: [], dailyDays: [], playDays: [], pendingArtwork: null,
};

function read(storage: Storage): DeviceProgress {
  const value = storage.getItem(progressKey);
  if (value === null) return emptyProgress;
  try {
    const parsed = progressSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : emptyProgress;
  } catch { return emptyProgress; }
}

export function readDeviceProgress() {
  try { return read(localStorage); }
  catch { return emptyProgress; }
}

function append(values: string[], value: string) {
  return values.includes(value) ? values : [...values, value];
}

export function advanceProgress(progress: DeviceProgress, event: ProgressEvent): DeviceProgress {
  if (event.type !== 'start') {
    const daily = event.type === 'daily-complete' ? event : undefined;
    if (daily && (progress.dailyDays.includes(daily.dailyDay) || progress.lateDailyDays?.includes(daily.dailyDay))) return progress;
    return {
      ...progress, completions: progress.completions + 1, pendingArtwork: event.artwork,
      completedArtworks: append(progress.completedArtworks, event.artwork),
      ...(daily && (daily.countsForStreak ? { dailyDays: [...progress.dailyDays, daily.dailyDay] }
        : { lateDailyDays: [...(progress.lateDailyDays ?? []), daily.dailyDay] })),
    };
  }
  const playDays = append(progress.playDays, event.day);
  const second = event.fresh && progress.pendingArtwork !== null && event.artwork !== progress.pendingArtwork;
  if (!second) return playDays === progress.playDays ? progress : { ...progress, playDays };
  return { ...progress, playDays, pendingArtwork: null, secondStarts: progress.secondStarts + 1 };
}

export function saveProgressEvents(events: readonly ActivityEvent[]): DeviceProgress | undefined {
  try {
    const storage = localStorage;
    const previous = read(storage);
    const credited = new Set([...previous.dailyDays, ...(previous.lateDailyDays ?? [])]);
    const receipts = new Map<string, Extract<ProgressEvent, { type: 'daily-complete' }>>();
    for (const receipt of readDailyReceipts(storage, credited)) {
      if (!day.safeParse(receipt.dailyDay).success || !artId.safeParse(receipt.artwork).success) continue;
      if (!receipts.has(receipt.dailyDay)) receipts.set(receipt.dailyDay, receipt);
    }
    const queuedDays = new Set(events.flatMap((event) => event.type === 'daily-saved' ? [event.dailyDay] : []));
    let next = previous;
    // Recover receipts left by a previous page before processing new activity. Live Daily
    // saves keep their place in the queue so a later start can consume the opportunity.
    for (const date of [...receipts.keys()].sort()) {
      if (!queuedDays.has(date)) next = advanceProgress(next, receipts.get(date)!);
    }
    for (const event of events) {
      const recorded = event.type === 'daily-saved' ? receipts.get(event.dailyDay) : event;
      if (recorded) next = advanceProgress(next, recorded);
    }
    if (next !== previous) storage.setItem(progressKey, JSON.stringify(next));
    return next;
  } catch { return undefined; }
}

export function streaks(progress: DeviceProgress, today: string) {
  const currentDay = dayIndex(today);
  const days = [...new Set(progress.dailyDays.map(dayIndex))].filter((index) => index <= currentDay).sort((left, right) => left - right);
  let chain = 0;
  let best = 0;
  let previous = -Infinity;
  for (const index of days) {
    chain = index === previous + 1 ? chain + 1 : 1;
    best = Math.max(best, chain);
    previous = index;
  }
  return { current: currentDay - previous <= 1 ? chain : 0, best };
}
