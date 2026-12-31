import { fileURLToPath } from 'node:url';
import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    legacy({ targets: ['ios_saf >= 9'], additionalLegacyPolyfills: ['whatwg-fetch'] }),
  ],
  define: { 'import.meta.env.VITE_LEGACY_CLIENT': JSON.stringify('true') },
  resolve: {
    alias: [{
      find: /^\.\/(Board3DView|LandingBackdrop3D|ModelViewer3D|modelSprites)$/,
      replacement: fileURLToPath(new URL('./src/legacyRendering.ts', import.meta.url)),
    }],
  },
  build: { outDir: 'dist-legacy' },
});
