import { cloudflare } from '@cloudflare/vite-plugin';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5174 },
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart({
      router: { quoteStyle: 'single' },
      // In the page itself, so the first view waits for nothing else.
      server: { build: { inlineCss: true } },
    }),
    react(),
  ],
  build: {
    // Pictures stay files, which browsers keep. See public/_headers.
    assetsInlineLimit: 0,
  },
});
