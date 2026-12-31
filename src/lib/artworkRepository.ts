import { createClient } from 'lugas/client';
import type { AppContract } from 'lugas';
import type { createApp } from '../../server/app';
import { catalogEntry, catalogEnvelope, packFiles, readPack, type CatalogEntry, type PackBytes } from '../../contracts/pack';
import { difficultyTier, mapDifficulty, parseVectorPackage } from './vectorArtwork';
import type { Artwork } from '../types/game';

type Api = AppContract<Awaited<ReturnType<typeof createApp>>>;

export async function loadArtworkPack(origin: string, signal?: AbortSignal) {
  const api = createClient<Api>({ baseUrl: origin });
  const response = await api.get('/api/v1/catalog', { init: { signal } });
  if (!response.ok) throw new Error('The artwork catalog could not be loaded');
  const { artworks } = catalogEnvelope.parse(response.data);
  const identities = new Set<string>();
  const entries: CatalogEntry[] = [];
  for (const raw of artworks) {
    const result = catalogEntry.safeParse(raw);
    if (!result.success) continue;
    const key = `${result.data.id}/${result.data.version}`;
    if (identities.has(key)) continue;
    identities.add(key);
    entries.push(result.data);
  }
  return { entries, discarded: artworks.length - entries.length };
}

export async function loadArtworkPlayData(entry: CatalogEntry, origin: string, signal?: AbortSignal, entries: readonly CatalogEntry[] = []): Promise<Artwork> {
  const folder = entry.manifest.slice(0, -'artwork.json'.length);
  const files = Object.fromEntries(await Promise.all(packFiles.map(async (file) => {
    const response = await fetch(new URL(`${folder}${file}`, origin), { signal, redirect: 'error' });
    if (!response.ok) throw new Error(`Could not load ${file}`);
    return [file, await response.arrayBuffer()];
  }))) as PackBytes;
  const { manifest, geometry, paint, palette } = await readPack(entry, files);
  const tier = entry.difficulty === undefined ? undefined : difficultyTier(entry.difficulty);
  const artwork = parseVectorPackage(manifest, geometry, palette, paint, {
    baseUrl: folder, loadOptions: { title: entry.title, category: entry.category, thumbnail: entry.thumbnail, difficultyTier: tier },
  });
  return {
    ...artwork,
    contentHash: entry.contentHash,
    variants: entry.levels?.flatMap((level) => {
      const target = entries.find((candidate) => candidate.id === level.id && candidate.version === level.version);
      return target ? [{ id: target.id, difficulty: mapDifficulty(difficultyTier(target.difficulty)), manifest: target.manifest,
        regionCount: target.regionCount, paletteCount: target.paletteCount }] : [];
    }),
  };
}
