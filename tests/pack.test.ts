import { beforeAll, describe, expect, test } from 'bun:test';
import { catalogEntry, catalogSchema, decode, packFiles, readPack, releaseHash, type PackBytes } from '../contracts/pack';
import { parseVectorPackage } from '../src/lib/vectorArtwork';
import sample from '../public/artworks/catalog.json';

const entry = catalogEntry.parse(sample.artworks[0]);
const folder = `public/artworks/${entry.id}/${entry.version}`;
let bytes: PackBytes;
const jsonBytes = (data: unknown) => new TextEncoder().encode(JSON.stringify(data)).buffer;

beforeAll(async () => {
  bytes = Object.fromEntries(await Promise.all(packFiles.map(async (name) => [name, await Bun.file(`${folder}/${name}`).arrayBuffer()]))) as PackBytes;
});

describe('lean runtime contract', () => {
  test('accepts native gradients and top ink but rejects ink authored behind a fill for shipping', async () => {
    const rich = catalogEntry.parse(sample.artworks.find(({ id }) => id === 'qa-easy'));
    const assets = Object.fromEntries(await Promise.all(packFiles.map(async (name) => [name,
      await Bun.file(`public/artworks/${rich.id}/${rich.version}/${name}`).arrayBuffer()]))) as PackBytes;
    const { paint } = await readPack(rich, assets, { shipping: true });
    expect(paint.gradients.map(({ type }) => type)).toEqual(['linear', 'radial']);
    expect(paint.inkPaths).toHaveLength(2);
    const behind = { ...paint, inkPaths: paint.inkPaths.map((ink) => ({ ...ink, z: -1 })) };
    await expect(readPack(rich, { ...assets, 'paint.json': jsonBytes(behind) }, { shipping: true })).rejects.toThrow('above the underpainting');
  });

  test('verified raw bytes preserve SVG order, stroke, palette mapping and authored tier', async () => {
    const { manifest, geometry, paint, palette } = await readPack(entry, bytes, { shipping: true });
    const raw = parseVectorPackage({ ...manifest, difficulty: { rating: 'master' } }, geometry, [
      { ...palette[0], id: 1, number: 99 }, ...palette.slice(1),
    ], paint);
    expect(raw.difficultyTier).toBe('master');
    expect(raw.difficulty).toBe('Hard');
    expect(raw.regions[0].colorIndex).toBe(99);
    expect(raw.regions[2].fillRule).toBe('nonzero');
    expect(raw.category).toBe(manifest.category);
    expect(raw.boundaryEdges?.filter(({ kind }) => kind === 'subdivision')).toHaveLength(1);
    expect(raw.boundaryEdges?.filter(({ kind }) => kind === 'artwork')).toHaveLength(4);
    expect(raw.edgeStyles).toEqual({ artwork: { stroke: '#29383E', strokeWidth: 1.6 }, subdivision: { stroke: '#7A8C94', strokeWidth: 0.85, dash: '3 2.2' } });
    expect(raw.underpainting?.paths[0]).toMatchObject({ z: 0, fill: '#4C7FE8', stroke: '#29383E', strokeWidth: 1.2 });
    const override = parseVectorPackage({ ...manifest, difficulty: 'easy' }, geometry, palette, paint, { loadOptions: { difficulty: 'Hard', thumbnail: entry.thumbnail } });
    expect(override).toMatchObject({ difficultyTier: 'easy', difficulty: 'Hard', thumbnail: entry.thumbnail });
  });

  test('rejects missing or stale card, missing paint and byte mismatches', async () => {
    const blank = new ArrayBuffer(0);
    await expect(readPack(entry, { ...bytes, 'card-lineart.svg': blank })).rejects.toThrow('line-art card');
    await expect(readPack(entry, { ...bytes, 'paint.json': blank })).rejects.toThrow();
    await expect(readPack({ ...entry, releaseHash: '0'.repeat(64) }, bytes)).rejects.toThrow('Release digest');
    const changedManifest = decode(bytes['artwork.json']) as object;
    const changed = { ...bytes, 'artwork.json': jsonBytes({ ...changedManifest, title: 'Tampered metadata' }) };
    expect(await releaseHash(changed)).not.toEqual(entry.releaseHash);
    await expect(readPack(entry, changed)).rejects.toThrow('Release digest');
    await expect(readPack({ ...entry, contentHash: '0'.repeat(64) }, bytes)).rejects.toThrow('Runtime digest');
  });

  test('rejects empty geometry, bad versions, duplicate ids, malformed paths and difficulty', async () => {
    const geometry = decode(bytes['regions.json']) as { regions: { id: string; d: string }[] };
    const manifest = decode(bytes['artwork.json']) as object;
    await expect(readPack(entry, { ...bytes, 'regions.json': jsonBytes({ ...geometry, regions: [] }) })).rejects.toThrow();
    await expect(readPack(entry, { ...bytes, 'regions.json': jsonBytes({ ...geometry, artworkVersion: '1.0.0' }) })).rejects.toThrow('identity');
    await expect(readPack(entry, { ...bytes, 'regions.json': jsonBytes({ ...geometry, regions: geometry.regions.map((region) => ({ ...region, id: 'same-id' })) }) })).rejects.toThrow('Duplicate region ID');
    for (const d of ['M 1 2 C 3 5 Z', 'M 1 2 a 0 3 4 Z', 'M 1 2', 'M 1 2 L 1e999 3']) {
      await expect(readPack(entry, { ...bytes, 'regions.json': jsonBytes({ ...geometry, regions: geometry.regions.map((region) => ({ ...region, d })) }) })).rejects.toThrow('path data');
    }
    await expect(readPack(entry, { ...bytes, 'palette.json': jsonBytes([]) })).rejects.toThrow();
    await expect(readPack(entry, { ...bytes, 'artwork.json': jsonBytes({ ...manifest, difficulty: { score: 12 } }) })).rejects.toThrow();
    await expect(readPack(entry, { ...bytes, 'artwork.json': jsonBytes({ ...manifest, schemaVersion: 2 }) })).rejects.toThrow();
  });

  test('strict catalog rejects empty, mixed, malformed and nonversioned paths', () => {
    expect(catalogSchema.safeParse({ ...sample, artworks: [] }).success).toBe(false);
    expect(catalogSchema.safeParse({ ...sample, artworks: [entry, { ...entry, thumbnail: '/artworks/unversioned.svg' }] }).success).toBe(false);
    expect(catalogSchema.safeParse({ ...sample, artworks: [entry, { ...entry, difficulty: { score: 1 } }] }).success).toBe(false);
  });
});
