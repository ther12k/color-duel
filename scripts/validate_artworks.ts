import { join } from 'node:path';
import { catalogFile, loadContent } from '../server/content';

if (Bun.version !== '1.5.0') throw new Error(`Expected Bun 1.5.0, got ${Bun.version}`);
const copy = process.argv.includes('--copy');
const root = 'public';
const { catalog, files } = await loadContent(root);
if (copy) {
  await Promise.all([catalogFile, ...files].map((file) => Bun.write(join('dist', file), Bun.file(join(root, file)))));
}
console.log(`Validated ${catalog.artworks.length} playable pack(s), revision ${catalog.revision}`);
