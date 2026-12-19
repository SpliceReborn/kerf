import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  server: { port: 4380, strictPort: true },
  preview: { port: 4381, strictPort: true },
});
