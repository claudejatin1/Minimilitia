import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: here('./client'), base: './', publicDir: here('./client/public'),
  resolve: { alias: { '@shared': here('./shared') } },
  server: { fs: { allow: [here('.')] }, host: true },
  worker: { format: 'es' },
  build: { outDir: here('./dist'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : id.includes('rapier3d') ? 'physics' : undefined) } } },
});
