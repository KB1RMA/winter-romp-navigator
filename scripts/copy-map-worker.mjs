/**
 * Copies MapLibre GL JS's background worker to where the app bundles it as a file, always from the installed version.
 *
 * The 3D view starts it from text, because a page opened from a file may not start a worker from another file.
 */
import { copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../apps/mobile/package.json', import.meta.url),
);

copyFileSync(
  require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'),
  new URL('../apps/mobile/assets/map/maplibre-worker.bin', import.meta.url),
);
