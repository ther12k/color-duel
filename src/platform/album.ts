import type { CatalogEntry } from '../../contracts/pack';
import { jakartaDay } from '../game/daily';
import type { RoundMode } from '../game/round';
import type { Artwork } from '../types/game';
import { getProgress } from '../lib/progressStore';

export type AlbumMode = 'solo' | 'studio';
type Identity = Pick<CatalogEntry, 'id' | 'version' | 'contentHash'>;
export type Save = { regionIds: string[]; customColors: Record<string, string> };
type Album = { draft?: Save; finished?: Save };
type DailyReceipt = { regionCount: number; countsForStreak: boolean };
type StoredSave = Save & { draft?: Save; dailyReceipt?: DailyReceipt };

const prefix = 'color-duel:album:v2:';
export const dailySavePrefix = 'color-duel:daily:v1:';
const keyFor = (pack: Identity, mode: RoundMode, dailyDay?: string) => dailyDay
  ? `${dailySavePrefix}${dailyDay}:${pack.id}:${pack.version}:${pack.contentHash}`
  : `${prefix}${pack.id}:${pack.version}:${pack.contentHash}:${mode}`;
const hex = /^#[0-9a-f]{6}$/i;

export function albumIdentity(artwork: Artwork): Identity {
  if (!artwork.contentVersion || !artwork.contentHash) throw new Error('Artwork is missing save identity');
  return { id: artwork.id, version: artwork.contentVersion, contentHash: artwork.contentHash };
}

function parseSave(value: Partial<Save> | null | undefined, mode: RoundMode, valid?: Set<string>): Save | undefined {
  if (!Array.isArray(value?.regionIds) || !value.regionIds.every((id) => typeof id === 'string')) return;
  const regionIds = [...new Set(value.regionIds)].filter((id) => !valid || valid.has(id));
  if (!regionIds.length) return;
  const ids = new Set(regionIds);
  const customColors = mode === 'studio' ? Object.fromEntries(
    Object.entries(value.customColors ?? {}).filter(([id, color]) => ids.has(id) && typeof color === 'string' && hex.test(color)),
  ) : {};
  return { regionIds, customColors };
}

function readAlbum(pack: Identity, mode: AlbumMode, total: number, valid?: Set<string>, dailyDay?: string): Album & { dailyReceipt?: DailyReceipt } {
  const raw = localStorage.getItem(keyFor(pack, mode, dailyDay));
  let value: StoredSave | null = null;
  if (raw !== null) {
    try { value = JSON.parse(raw); }
    catch { return {}; }
  }
  const primary = parseSave(raw === null && !dailyDay ? readLegacyStudio(pack, total, mode) : value, mode, valid);
  if (primary?.regionIds.length === total) return { finished: primary, draft: parseSave(value?.draft, mode, valid), dailyReceipt: value?.dailyReceipt };
  return { draft: primary };
}

export function readPlayableSave(artwork: Artwork, mode: AlbumMode, slot: keyof Album, dailyDay?: string): Save | undefined {
  const valid = new Set(artwork.regions.map(({ id }) => id));
  try { return readAlbum(albumIdentity(artwork), mode, valid.size, valid, dailyDay)[slot]; }
  catch { return undefined; }
}

function readLegacyStudio(identity: Identity, regionCount: number, mode: AlbumMode): Save | undefined {
  if (mode !== 'studio') return;
  const legacy = getProgress(identity.id, identity.version);
  if (!legacy || !Array.isArray(legacy.completedRegionIds) || legacy.totalRegions !== regionCount) return;
  const customColors = legacy.customRegionColors ?? {};
  if (legacy.completedRegionIds.some((id) => typeof id !== 'string' || !hex.test(customColors[id] ?? ''))) return;
  return { regionIds: [...new Set(legacy.completedRegionIds)], customColors };
}

export function albumSaves(entry: CatalogEntry, mode: AlbumMode, dailyDay?: string): { draft: boolean; finished: boolean } {
  try {
    const { draft, finished } = readAlbum(entry, mode, entry.regionCount, undefined, dailyDay);
    return { draft: Boolean(draft), finished: Boolean(finished) };
  } catch {
    return { draft: false, finished: false };
  }
}

export function* readDailyReceipts(storage: Storage, credited: ReadonlySet<string>) {
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(dailySavePrefix)) continue;
    const [dailyDay, artwork, version, contentHash] = key.slice(dailySavePrefix.length).split(':', 4);
    if (!dailyDay || credited.has(dailyDay) || !artwork || !version || !contentHash) continue;
    const raw = storage.getItem(key);
    if (raw === null) continue;
    let save: StoredSave | null;
    try { save = JSON.parse(raw); }
    catch { continue; }
    const receipt = save?.dailyReceipt;
    const paint = parseSave(save, 'solo');
    if (typeof receipt?.countsForStreak !== 'boolean' || !paint || paint.regionIds.length !== receipt.regionCount) continue;
    yield { type: 'daily-complete' as const, artwork, dailyDay, countsForStreak: receipt.countsForStreak };
  }
}

export function savePlayerAttempt(artwork: Artwork, mode: RoundMode, attempt: Save, replace = false, dailyDay?: string,
  countsForStreak?: boolean): keyof Album | false {
  const valid = new Set(artwork.regions.map(({ id }) => id));
  const snapshot = parseSave(attempt, mode, valid);
  if (!snapshot || snapshot.regionIds.length !== attempt.regionIds.length) return false;
  const complete = snapshot.regionIds.length === valid.size;
  if (replace && (!complete || mode === 'smart-duel')) return false;
  try {
    const identity = albumIdentity(artwork);
    if (mode === 'smart-duel') {
      localStorage.setItem(keyFor(identity, mode), JSON.stringify(snapshot));
      return 'draft';
    }
    const key = keyFor(identity, mode, dailyDay);
    const { finished, dailyReceipt } = readAlbum(identity, mode, valid.size, valid, dailyDay);
    const keepFinished = finished && !replace;
    const paint = keepFinished ? { ...finished, draft: snapshot } : snapshot;
    // The full paint and its completion receipt share one storage write.
    const receipt = dailyDay ? dailyReceipt ?? (complete ? {
      regionCount: valid.size, countsForStreak: countsForStreak ?? (dailyDay === jakartaDay()),
    } : undefined) : undefined;
    localStorage.setItem(key, JSON.stringify(receipt ? { ...paint, dailyReceipt: receipt } : paint));
    return complete && !keepFinished ? 'finished' : 'draft';
  } catch {
    return false;
  }
}
