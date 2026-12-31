import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineApp, json, route } from 'lugas';
import { createTestServer } from 'lugas/testing';
import { createApp } from '../server/app';
import { catalogFile, loadContent } from '../server/content';
import { loadArtworkPack, loadArtworkPlayData } from '../src/lib/artworkRepository';
import sample from '../public/artworks/catalog.json';

let root: string;
let server: ReturnType<typeof createTestServer>;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'color-duel-http-'));
  const { files } = await loadContent('public');
  await Promise.all([catalogFile, ...files].map((name) => Bun.write(join(root, name), Bun.file(join('public', name)))));
  await Bun.write(join(root, 'index.html'), '<!doctype html><title>Color Duel</title>');
  await Bun.write(join(root, 'assets/entry-123.js'), 'console.log("Color Duel");');
  await Bun.write(join(root, '.vite/manifest.json'), JSON.stringify({ main: { file: 'assets/entry-123.js' } }));
  server = createTestServer(await createApp(root), { hostname: '127.0.0.1' });
});

afterAll(async () => {
  await server?.stop();
  if (root) await rm(root, { recursive: true, force: true });
});

test('Lugas owns the exact API, shell, and versioned files with clear cache policy', async () => {
  const headers = { accept: 'text/html' };
  for (const path of ['/', '/app/play/qa-composition']) {
    const shell = await server.fetch(path, { headers });
    expect(shell.status).toBe(200);
    expect(shell.headers.get('cache-control')).toBe('no-cache');
    expect(await shell.text()).toContain('<title>Color Duel</title>');
    expect(await (await server.fetch(path, { method: 'HEAD' })).text()).toBe('');
  }
  const api = await server.fetch('/api/v1/catalog');
  expect(api.headers.get('content-type')).toStartWith('application/json');
  expect(api.headers.get('cache-control')).toBe('no-cache');
  expect(await api.json()).toEqual(sample);
  const { entries } = await loadArtworkPack(server.url);
  const artwork = await loadArtworkPlayData(entries[0], server.url);
  expect(artwork.regions).toHaveLength(3);
  for (const [path, mime] of [[entries[0].thumbnail, 'image/svg+xml'], [entries[0].manifest, 'application/json'], ['/assets/entry-123.js', 'javascript']]) {
    const asset = await server.fetch(path);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-type')).toContain(mime);
    expect(asset.headers.get('cache-control')).toContain('immutable');
  }
  for (const accept of ['application/json', 'text/html']) {
    for (const path of ['/api/v1/missing', '/assets/missing.js', '/artworks/missing.svg', '/artworks/catalog.json']) {
      const missing = await server.fetch(path, { headers: { accept } });
      expect(missing.status).toBe(404);
      expect(missing.headers.get('content-type')).toBe('application/problem+json');
      expect(await missing.json()).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    }
  }
  expect((await server.fetch('/app/play/qa-composition', { method: 'POST', headers })).status).toBe(404);
});

test('overlap and duplicate shipping pack identity fail closed', async () => {
  expect(() => createTestServer(defineApp({
    routes: { '/app/api': { GET: route({ handler: () => json(200, {}) }) } },
    spa: { shell: join(root, 'index.html'), navigations: ['/app/*'] },
  }))).toThrow("SPA navigation '/app/*' overlaps route '/app/api'");
  await Bun.write(join(root, catalogFile), JSON.stringify({ ...sample, artworks: [...sample.artworks, ...sample.artworks] }));
  await expect(loadContent(root)).rejects.toThrow('Duplicate pack identity');
});

test('CD-08: the runtime artwork preserves the real catalog metadata and respects an override', async () => {
  const { entries: [entry] } = await loadArtworkPack(server.url);
  const artwork = await loadArtworkPlayData(entry, server.url);
  const manifest = await (await server.fetch(entry.manifest)).json();
  expect(entry.category).toBe(manifest.category);
  expect(artwork).toMatchObject({
    category: entry.category, categoryGroup: 'Nature', title: entry.title, difficultyTier: entry.difficulty, difficulty: 'Easy',
    thumbnail: entry.thumbnail, id: entry.id, contentVersion: entry.version, contentHash: entry.contentHash,
  });
  const override = await loadArtworkPlayData({ ...entry, title: 'Catalog title', category: 'Independent Studio', difficulty: { rating: 'hard' } }, server.url);
  expect(override).toMatchObject({
    category: 'Independent Studio', title: 'Catalog title', difficultyTier: 'hard', difficulty: 'Hard',
    thumbnail: entry.thumbnail, id: entry.id, contentVersion: entry.version, contentHash: entry.contentHash,
  });
});
