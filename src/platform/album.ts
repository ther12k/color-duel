import type { CatalogEntry } from '../../contracts/pack';
import type { Artwork } from '../types/game';
import { getProgress } from '../lib/progressStore';

export type AlbumMode = 'solo' | 'studio';
type Identity = Pick<CatalogEntry, 'id' | 'version' | 'contentHash'>;
export type Save = { regionIds: string[]; customColors: Record<string, string> };

const prefix = 'color-duel:album:v2:';
const keyFor = (pack: Identity, mode: AlbumMode) => `${prefix}${pack.id}:${pack.version}:${pack.contentHash}:${mode}`;
const hex = /^#[0-9a-f]{6}$/i;

export function albumIdentity(artwork: Artwork): Identity {
  if (!artwork.contentVersion || !artwork.contentHash) throw new Error('Artwork is missing save identity');
  return { id: artwork.id, version: artwork.contentVersion, contentHash: artwork.contentHash };
}

export function readAlbum(pack: Identity, mode: AlbumMode): Save | undefined {
  try {
    const raw = localStorage.getItem(keyFor(pack, mode));
    if (raw === null) return;
    const value = JSON.parse(raw);
    if (!Array.isArray(value?.regionIds) || !value.regionIds.every((id: unknown) => typeof id === 'string')) return;
    const regionIds = [...new Set<string>(value.regionIds)];
    const customColors = mode === 'studio' && value.customColors ? Object.fromEntries(
      Object.entries(value.customColors).filter(([id, color]) => regionIds.includes(id) && typeof color === 'string' && hex.test(color)),
    ) as Record<string, string> : {};
    return { regionIds, customColors };
  } catch {
    return;
  }
}

export function readPlayableSave(artwork: Artwork, mode: AlbumMode): Save | undefined {
  const identity = albumIdentity(artwork);
  const current = readAlbum(identity, mode);
  const valid = new Set(artwork.regions.map(({ id }) => id));
  if (current) return { ...current, regionIds: current.regionIds.filter((id) => valid.has(id)) };
  const legacy = readLegacyStudio(identity, valid.size, mode);
  if (legacy?.regionIds.every((id) => valid.has(id))) return legacy;
}

function readLegacyStudio(identity: Identity, regionCount: number, mode: AlbumMode): Save | undefined {
  if (mode !== 'studio') return;
  const legacy = getProgress(identity.id, identity.version);
  if (!legacy || !Array.isArray(legacy.completedRegionIds) || legacy.totalRegions !== regionCount) return;
  const customColors = legacy.customRegionColors ?? {};
  if (legacy.completedRegionIds.some((id) => typeof id !== 'string' || !hex.test(customColors[id] ?? ''))) return;
  return { regionIds: [...new Set(legacy.completedRegionIds)], customColors };
}

export function albumCount(entry: CatalogEntry, mode: AlbumMode): number {
  return (readAlbum(entry, mode) ?? readLegacyStudio(entry, entry.regionCount, mode))?.regionIds.length ?? 0;
}

export function savePlayerFill(artwork: Artwork, mode: AlbumMode, regionId: string, color?: string): boolean {
  if (!artwork.regions.some(({ id }) => id === regionId)) return false;
  const previous = readPlayableSave(artwork, mode);
  const regionIds = [...new Set([...(previous?.regionIds ?? []), regionId])];
  const customColors = { ...previous?.customColors };
  if (mode === 'studio' && color && hex.test(color)) customColors[regionId] = color;
  else delete customColors[regionId];
  try {
    localStorage.setItem(keyFor(albumIdentity(artwork), mode), JSON.stringify({ regionIds, customColors }));
    return true;
  } catch {
    return false;
  }
}
