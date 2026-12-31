import { readFile } from 'node:fs/promises';
import { codecovVitePlugin } from '@codecov/vite-plugin';
import { fileURLToPath } from 'node:url';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { readCommit } from '../../scripts/commit.cjs';
import { THEME_COLORS, THEME_CSS } from '../../packages/shared/src/theme.ts';

// Set by .github/workflows/coverage.yml, so deploys and builds here send nothing.
const bundleReport = process.env['CODECOV_BUNDLE'];

// The services' version, which release-please keeps here.
const { '.': version } = JSON.parse(
  await readFile(
    new URL('../../.release-please-manifest.json', import.meta.url),
    'utf8',
  ),
) as { '.': string };

export default defineConfig({
  // Which build this is, for the menu.
  define: {
    __VERSION__: JSON.stringify(version),
    __COMMIT__: JSON.stringify(readCommit()),
  },
  // The router plugin goes first. It writes src/routeTree.gen.ts and gives each view its own chunk.
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      quoteStyle: 'single',
    }),
    react(),
    // The shared theme as CSS variables, in the page before anything draws.
    {
      name: 'theme',
      transformIndexHtml: () => [
        { tag: 'style', children: THEME_CSS, injectTo: 'head' },
        ...THEME_COLORS.map(({ media, color }) => ({
          tag: 'meta',
          attrs: { name: 'theme-color', media, content: color },
          injectTo: 'head' as const,
        })),
      ],
    },
    // `npm run dev` has no server behind it, so it hands out the map built on this computer.
    {
      name: 'local-map',
      configureServer: ({ middlewares }) => {
        // First, because the map's address starts the same. Most computers have no close-up.
        middlewares.use('/api/v1/map/close-up', (_request, response) => {
          readFile(
            fileURLToPath(
              new URL('../../data/drone/close-up.json', import.meta.url),
            ),
          ).then(
            (closeUp) => {
              response.setHeader('Content-Type', 'application/json');
              response.end(closeUp);
            },
            () => {
              response.statusCode = 404;
              response.end();
            },
          );
        });
        middlewares.use('/api/v1/map', (_request, response, next) => {
          readFile(
            fileURLToPath(
              new URL('../../data/romp-pack.json', import.meta.url),
            ),
          ).then((pack) => {
            response.setHeader('Content-Type', 'application/json');
            response.end(pack);
          }, next);
        });
      },
    },
    // Tells Codecov what the build weighs. Last, so it measures what the others made.
    bundleReport
      ? codecovVitePlugin({
          enableBundleAnalysis: true,
          bundleName: 'web-map',
          dryRun: bundleReport === 'dry-run',
          gitService: 'github',
          // Only a job allowed to ask GitHub for a token has this. A fork's uploads without one.
          ...(process.env['ACTIONS_ID_TOKEN_REQUEST_URL']
            ? { oidc: { useGitHubOIDC: true } }
            : {}),
          telemetry: false,
        })
      : null,
  ],
  // The models, map style and 3D engine are the phone app's own, so both draw the same map.
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../mobile/src', import.meta.url)),
    },
  },
  build: {
    // maplibre-gl alone is past the usual warning size.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      output: {
        // Apart, so a change to one leaves the others cached.
        codeSplitting: {
          groups: [
            { name: 'maplibre', test: /node_modules\/maplibre-gl/ },
            {
              name: 'react',
              test: /node_modules\/(react|react-dom|scheduler)\//,
            },
          ],
        },
      },
    },
  },
});
