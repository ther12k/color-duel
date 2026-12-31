import { strict as assert } from 'node:assert';
import { loadArtworkPack, loadArtworkPlayData } from '../src/lib/artworkRepository';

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
  assert.equal(entries.length, 1);
  const artwork = await loadArtworkPlayData(entries[0], origin);
  assert.equal(artwork.regions.length, 3);
  const shell = await fetch(`${origin}/app/play/${artwork.id}`);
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
  const check = Bun.spawn([process.execPath, 'scripts/check_play_pipeline.tsx', artwork.id, origin], { stdout: 'inherit', stderr: 'inherit' });
  assert.equal(await check.exited, 0);
  console.log(`Built Lugas smoke passed: ${process.platform} ${process.arch}`);
} finally {
  clearTimeout(timer);
  child.kill();
  await child.exited;
}
