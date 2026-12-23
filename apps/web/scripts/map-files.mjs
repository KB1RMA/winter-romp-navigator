/**
 * Keeps the private map in a private R2 bucket, so that CI can build the site with it.
 * The repository is public, so the map is never committed.
 *
 *   npm run map:push -w apps/web   after editing the map
 *   npm run map:pull -w apps/web   in CI, or on a new computer
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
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

const DATA = fileURLToPath(new URL('../../../data/', import.meta.url));

const copy = (verb, folder) => {
  FILES.forEach((name) => {
    execFileSync(
      'npx',
      [
        'wrangler',
        'r2',
        'object',
        verb,
        `${BUCKET}/${name}`,
        `--file=${join(folder, name)}`,
        '--remote',
      ],
      { stdio: 'inherit' },
    );
  });
};

/**
 * Wrangler empties the file it writes to before it knows the download will work, and git has no copy of these.
 * So they arrive in a folder of their own, and replace the map only once all of them are here.
 */
const pull = () => {
  // Named so that git ignores it, and inside data/ so that moving a file cannot fail halfway.
  const arrivals = mkdtempSync(join(DATA, 'romp-pull-'));

  try {
    copy('get', arrivals);
    FILES.forEach((name) => {
      renameSync(join(arrivals, name), join(DATA, name));
    });
  } finally {
    rmSync(arrivals, { recursive: true, force: true });
  }
};

if (action === 'push') copy('put', DATA);
else pull();
