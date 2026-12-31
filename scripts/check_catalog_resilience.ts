import { strict as assert } from 'node:assert';
import { defineApp, json, route } from 'lugas';
import { createTestServer } from 'lugas/testing';
import { loadArtworkPack } from '../src/lib/artworkRepository';
import sample from '../public/artworks/catalog.json';

const good = sample.artworks[0];
const broken = { ...good, id: 'bad-path' };
let payload: unknown = sample;
const server = createTestServer(defineApp({
  routes: { '/api/v1/catalog': { GET: route({ handler: () => json(200, payload) }) } },
}), { hostname: '127.0.0.1' });
try {
  payload = { ...sample, artworks: [broken, good, good] };
  const mixed = await loadArtworkPack(server.url);
  assert.deepEqual(mixed.entries.map(({ id }) => id), [good.id]);
  assert.equal(mixed.discarded, 2);
  payload = { ...sample, artworks: [broken, null] };
  assert.deepEqual(await loadArtworkPack(server.url), { entries: [], discarded: 2 });
  payload = { ...sample, artworks: [] };
  assert.deepEqual(await loadArtworkPack(server.url), { entries: [], discarded: 0 });
  payload = { ...sample, schemaVersion: 999 };
  await assert.rejects(loadArtworkPack(server.url));
  console.log('Lugas catalog resilience: mixed, all-invalid, empty and unknown schema passed');
} finally {
  await server.stop();
}
