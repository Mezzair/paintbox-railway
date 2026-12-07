import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// Relative base so the build can be hosted from any path (root or subfolder).
// Files in public/ (manifest, icons, sw.js) are referenced relative to index.html.
// The Cloudflare plugin builds the static-assets Worker that `cf deploy` uploads.
export default defineConfig({
  base: './',
  plugins: [cloudflare()],
});
