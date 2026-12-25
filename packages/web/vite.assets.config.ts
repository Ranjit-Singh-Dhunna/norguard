import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'serve-assets-gallery-root',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === '/' || req.url?.startsWith('/?')) {
            req.url = '/assets.html';
          }
          next();
        });
      },
    },
  ],
  server: {
    port: 5180,
    strictPort: true,
    open: false,
  },
  appType: 'mpa',
});
