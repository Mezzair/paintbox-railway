import { defineConfig } from 'vite';

// Relative base so the build can be hosted from any path (root or subfolder).
// Files in public/ (manifest, icons, sw.js) are referenced relative to index.html.
export default defineConfig({
  base: './',
});
