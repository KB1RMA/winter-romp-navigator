/**
 * Keeps the private map in a private R2 bucket, so that CI can build the site with it.
 * The repository is public, so the map is never committed.
 *
 *   npm run map:push -w apps/web   after editing the map
 *   npm run map:pull -w apps/web   in CI, or on a new computer
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BUCKET = 'winter-romp-map';
const FILES = [
  'romp.gpx',
  'romp-2021.geojson',
  'romp-2022.geojson',
  'romp-2023.geojson',
  'romp-drives.geojson',
];

const action = process.argv[2];
if (action !== 'push' && action !== 'pull')
  throw new Error('Say "push" or "pull"');

FILES.forEach((name) => {
  const file = fileURLToPath(new URL(`../../../data/${name}`, import.meta.url));
  execFileSync(
    'npx',
    [
      'wrangler',
      'r2',
      'object',
      action === 'push' ? 'put' : 'get',
      `${BUCKET}/${name}`,
      `--file=${file}`,
      '--remote',
    ],
    { stdio: 'inherit' },
  );
});
