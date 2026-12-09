import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The React page lives in client/ and builds into dist/, which Express serves.
// `npm run dev` runs Vite with hot reload and forwards /api to `npm run serve`.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  // Recharts is most of the bundle; one ~650 kB file is fine for an internal page.
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 800 },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
