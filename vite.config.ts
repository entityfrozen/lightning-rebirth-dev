import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

// Keep the existing application unbundled: Vite copies public/ verbatim.
// The small build entry is separate from Chroma's real index.html.
export default defineConfig({
  plugins: [cloudflare()],
  publicDir: 'public',
  build: {
    rollupOptions: { input: 'cloudflare/build-entry.html' }
  }
});
