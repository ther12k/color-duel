import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    publicDir: false,
    build: { manifest: true },
    optimizeDeps: { esbuildOptions: { conditions: ['bun', 'module', 'browser', 'development'] } },
    resolve: {
      conditions: ['bun', 'module', 'browser', 'development|production'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      proxy: { '/api': 'http://127.0.0.1:4174', '/artworks': 'http://127.0.0.1:4174' },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
});
