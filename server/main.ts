import { createApp } from './app';

if (Bun.version !== '1.5.0') throw new Error(`Expected Bun 1.5.0, got ${Bun.version}`);
const dev = process.argv.includes('--dev');
const studio = process.argv.includes('--studio-test');
const artReview = process.argv.includes('--art-review');
const root = process.env.COLOR_DUEL_ROOT ?? (dev ? 'public' : artReview ? 'dist-art-review' : 'dist');
const app = await createApp(root, dev ? 'dev' : studio ? 'studio' : 'built');
const server = app.serve({
  hostname: '127.0.0.1', port: Number(process.env.PORT ?? (dev ? 4174 : 4173)), development: false,
  shutdown: { signals: true, drainDeadlineMs: 5000 },
});
console.log(`Color Duel ready at ${server.url.origin}`);
