import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build`      → ONE self-contained dist/index.html (double-click to play, ~55 MB).
// `npm run build:web`  → dist-web/ folder for hosting: models, garage and district are separate
//                        files that download only when the game needs them (fast first load).
export default defineConfig(({ mode }) => mode === 'web'
  ? { base: './', build: { outDir: 'dist-web', assetsInlineLimit: 4096, chunkSizeWarningLimit: 5000 }, test: { environment: 'node', include: ['tests/**/*.test.js'] } }
  : { base: './', plugins: [viteSingleFile()], build: { assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 5000 }, test: { environment: 'node', include: ['tests/**/*.test.js'] } });
