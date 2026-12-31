import { join } from 'node:path';
import { assertUnique, catalogSchema, packFiles, readPack, type CatalogEntry, type PackBytes } from '../contracts/pack';

export const catalogFile = 'artworks/catalog.json';
export const packDirectory = (entry: CatalogEntry) => `artworks/${entry.id}/${entry.version}`;

export async function loadContent(root: string, shipping = true) {
  const catalog = catalogSchema.parse(await Bun.file(join(root, catalogFile)).json());
  assertUnique(catalog.artworks.map((entry) => `${entry.id}/${entry.version}`), 'pack identity');
  const files = await Promise.all(catalog.artworks.map(async (entry) => {
    const directory = packDirectory(entry);
    const bytes = Object.fromEntries(await Promise.all(packFiles.map(async (file) => [file, await Bun.file(join(root, directory, file)).arrayBuffer()]))) as PackBytes;
    await readPack(entry, bytes, { shipping });
    return packFiles.map((file) => `${directory}/${file}`);
  }));
  return { catalog, files: files.flat() };
}
