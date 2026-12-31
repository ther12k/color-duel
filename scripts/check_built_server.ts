import { strict as assert } from 'node:assert';
import { packFiles } from '../contracts/pack';
import { loadArtworkPack, loadArtworkPlayData } from '../src/lib/artworkRepository';
import shippedCatalog from '../public/artworks/catalog.json';
import reviewCatalog from '../art-review/artworks/catalog.json';

if (Bun.version !== '1.5.0') throw new Error(`Expected Bun 1.5.0, got ${Bun.version}`);
const child = Bun.spawn([process.execPath, 'dist-server/main.js'], { env: { ...process.env, PORT: '0' }, stdout: 'pipe', stderr: 'inherit' });
let output = '';
let origin: string | undefined;
const reader = child.stdout.getReader();
const timer = setTimeout(() => child.kill(), 10_000);
try {
  while (!origin) {
    const result = await reader.read();
    if (result.done) throw new Error(`Lugas exited before readiness: ${output}`);
    output += new TextDecoder().decode(result.value);
    origin = output.match(/Color Duel ready at (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
  }
  const { entries, discarded } = await loadArtworkPack(origin);
  assert.equal(discarded, 0);
  assert.deepEqual(entries, shippedCatalog.artworks);
  for (const entry of reviewCatalog.artworks) {
    const directory = `artworks/${entry.id}/${entry.version}`;
    for (const file of packFiles) {
      assert.equal(await Bun.file(`dist/${directory}/${file}`).exists(), false, `Held file copied: ${entry.id}/${file}`);
      const response: Response = await fetch(`${origin}/${directory}/${file}`);
      assert.equal(response.status, 404, `Held file served: ${entry.id}/${file}`);
      await response.body?.cancel();
    }
  }
  for (const entry of entries) {
    const artwork = await loadArtworkPlayData(entry, origin);
    assert.equal(artwork.regions.length, entry.regionCount);
    assert.equal(artwork.palette.length, entry.paletteCount);
    assert.equal(artwork.difficultyTier, entry.difficulty);
  }
  const [sample] = entries;
  const shell = await fetch(`${origin}/app/play/${sample.id}`);
  assert.equal(shell.status, 200);
  const html = await shell.text();
  const assets = [...html.matchAll(/(?:href|src)="(\/assets\/[^\"]+)"/g)];
  assert(assets.length >= 2);
  for (const [, asset] of assets) {
    const response: Response = await fetch(`${origin}${asset}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /immutable/);
    if (asset.endsWith('.js')) assert.doesNotMatch(await response.text(), /Bun\.(?:serve|file|listen)|bun:sqlite|node:fs/);
  }
  const check = Bun.spawn([process.execPath, 'scripts/check_play_pipeline.tsx', sample.id, origin], { stdout: 'inherit', stderr: 'inherit' });
  assert.equal(await check.exited, 0);
  console.log(`Built Lugas smoke passed: ${process.platform} ${process.arch}`);
} finally {
  clearTimeout(timer);
  child.kill();
  await child.exited;
}
