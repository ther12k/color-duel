import { join } from 'node:path';
import { assertUnique } from '../contracts/pack';
import { catalogFile, loadContent } from '../server/content';

if (Bun.version !== '1.5.0') throw new Error(`Expected Bun 1.5.0, got ${Bun.version}`);
const copy = process.argv.includes('--copy');
const review = process.argv.includes('--review');
const published = await loadContent('public');
const draft = review ? await loadContent('art-review') : undefined;
const catalog = draft ? {
  ...published.catalog,
  revision: `${published.catalog.revision}+${draft.catalog.revision}`,
  artworks: [...published.catalog.artworks, ...draft.catalog.artworks],
} : published.catalog;
assertUnique(catalog.artworks.map((entry) => `${entry.id}/${entry.version}`), 'pack identity');
if (copy) {
  const destination = review ? 'dist-art-review' : 'dist';
  const copyFiles = (root: string, files: string[]) => files.map((file) =>
    Bun.write(join(destination, file), Bun.file(join(root, file))));
  await Promise.all([...copyFiles('public', published.files), ...copyFiles('art-review', draft?.files ?? [])]);
  await Bun.write(join(destination, catalogFile), draft ? `${JSON.stringify(catalog, null, 2)}\n` : Bun.file(join('public', catalogFile)));
}
console.log(`Validated ${catalog.artworks.length} playable pack(s), revision ${catalog.revision}`);
