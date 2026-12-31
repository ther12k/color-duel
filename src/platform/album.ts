import type { CatalogEntry } from '../../contracts/pack';
import type { RoundMode } from '../game/round';
import type { Artwork } from '../types/game';
import { getProgress } from '../lib/progressStore';

export type AlbumMode = 'solo' | 'studio';
type Identity = Pick<CatalogEntry, 'id' | 'version' | 'contentHash'>;
export type Save = { regionIds: string[]; customColors: Record<string, string> };
type Album = { draft?: Save; finished?: Save };

const prefix = 'color-duel:album:v2:';
const keyFor = (pack: Identity, mode: RoundMode, dailyDay?: string) => dailyDay
  ? `color-duel:daily:v1:${dailyDay}:${pack.id}:${pack.version}:${pack.contentHash}`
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

function readAlbum(pack: Identity, mode: AlbumMode, total: number, valid?: Set<string>, dailyDay?: string): Album {
  const raw = localStorage.getItem(keyFor(pack, mode, dailyDay));
  let value: (Save & { draft?: Save }) | null = null;
  if (raw !== null) {
    try { value = JSON.parse(raw); }
    catch { return {}; }
  }
  const primary = parseSave(raw === null && !dailyDay ? readLegacyStudio(pack, total, mode) : value, mode, valid);
  if (primary?.regionIds.length === total) return { finished: primary, draft: parseSave(value?.draft, mode, valid) };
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

export function savePlayerAttempt(artwork: Artwork, mode: RoundMode, attempt: Save, replace = false, dailyDay?: string): keyof Album | false {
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
    const { finished } = readAlbum(identity, mode, valid.size, valid, dailyDay);
    const keepFinished = finished && !replace;
    localStorage.setItem(keyFor(identity, mode, dailyDay), JSON.stringify(keepFinished ? { ...finished, draft: snapshot } : snapshot));
    return complete && !keepFinished ? 'finished' : 'draft';
  } catch {
    return false;
  }
}
