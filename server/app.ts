import { resolve } from 'node:path';
import { defineApp, json, problem, route } from 'lugas';
import { loadContent } from './content';

const immutable = 'public, max-age=31536000, immutable';
type ViteChunk = { file: string; css?: string[]; assets?: string[] };

export async function createApp(root: string, mode: 'built' | 'dev' | 'studio' = 'built') {
  const { catalog, files } = await loadContent(root, mode !== 'studio');
  const packAssets = Object.fromEntries(files.map((file) => [
    `/${file}`, { path: resolve(root, file), cacheControl: immutable },
  ]));
  const built = mode !== 'dev';
  const manifest = built ? await Bun.file(resolve(root, '.vite/manifest.json')).json() as Record<string, ViteChunk> : {};
  const frontend = new Set(Object.values(manifest).flatMap(({ file, css, assets }) => [file, ...(css ?? []), ...(assets ?? [])]));
  const frontendAssets = Object.fromEntries([...frontend].map((file) => {
    if (!/^assets\/[\w.-]+$/.test(file)) throw new Error(`Unexpected build asset: ${file}`);
    return [`/${file}`, { path: resolve(root, file), cacheControl: immutable }];
  }));
  return defineApp({
    secureHeaders: true,
    routes: {
      '/api/v1/catalog': { GET: route({ handler: () => json(200, catalog, { headers: { 'cache-control': 'no-cache' } }) }) },
    },
    notFound: () => problem(404, { title: 'Not Found', status: 404, code: 'NOT_FOUND' }),
    assets: { files: { ...frontendAssets, ...packAssets } },
    ...(built ? { spa: { shell: resolve(root, 'index.html'), navigations: ['/', '/app/*'] } } : {}),
  });
}
