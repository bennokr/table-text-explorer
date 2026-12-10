import { defineConfig, defaultClientConditions } from 'vite';
import { fileURLToPath } from 'node:url';

const noStore = { 'Cache-Control': 'no-store' };

export default defineConfig(({ command }) => {
  return {
    // GitHub Pages serves project sites below /<repository>/; local builds stay at '/'.
    base: process.env.BASE_PATH ?? '/',
    publicDir: command === 'serve' ? 'public' : '.cache/public-build',
    resolve: {
      alias: { 'node:zlib': fileURLToPath(new URL('./src/zlib.js', import.meta.url)) },
      // ORT's supported external-WASM entry avoids a second bundled runtime binary.
      conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions],
    },
    worker: { format: 'es' },
    // Discover worker-only dependencies before analysis, avoiding dev-page reloads.
    optimizeDeps: { include: ['@huggingface/transformers', 'umap-js', '@irbisadm/statfmt'] },
    // Local servers are for development and tests. Chrome's in-memory cache (incognito, Playwright) cannot store the
    // 16 MB scipy wheel and logs "Failed to fetch" before Pyodide retries; no-store skips the cache write.
    server: { host: '127.0.0.1', headers: noStore },
    preview: { headers: noStore },
    build: { target: 'esnext', outDir: 'dist',
      rolldownOptions: { input: fileURLToPath(new URL('./index.html', import.meta.url)) } },
  };
});
