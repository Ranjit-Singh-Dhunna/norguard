import { fileURLToPath } from 'node:url';
import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    {
      name: 'legacy-startup-message',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html.replace(
          /<p id="legacy-help">[^\n]*<\/p>/,
          '<p id="legacy-help">Starting the iOS 9 edition…</p>' +
          `<script>
          function reportLegacyError(error) {
            var help = document.getElementById("legacy-help");
            if (help) help.textContent = "Legacy startup error: " + (error.message || error);
          }
          window.addEventListener("error", function (event) {
            if (event.message) reportLegacyError(event.message);
            else if (event.target && /vite-legacy/.test(event.target.id || "")) {
              reportLegacyError("Could not download the game scripts.");
            }
          }, true);
          </script>`,
          ).replace(
            /(<script nomodule[^>]*id="vite-legacy-entry"[^>]*>)([^<]*System\.import\(e\.getAttribute\('data-src'\)\))([^<]*<\/script>)/,
            '$1$2.catch(reportLegacyError)$3',
          );
        },
      },
    },
    legacy({ targets: ['ie 11', 'ios_saf 9'], additionalLegacyPolyfills: ['whatwg-fetch'] }),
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
