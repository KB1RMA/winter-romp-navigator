/**
 * Keeps the private map in a private R2 bucket, so that CI can build the site with it.
 * The repository is public, so the map is never committed.
 *
 *   npm run map:push -w apps/web   after editing the map
 *   npm run map:pull -w apps/web   in CI, or on a new computer
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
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
/** Not every map has these, so a missing one is not a failure. */
const OPTIONAL = ['romp-traced.geojson', 'romp-license.txt'];

const action = process.argv[2];
if (action !== 'push' && action !== 'pull')
  throw new Error('Say "push" or "pull"');

const DATA = fileURLToPath(new URL('../../../data/', import.meta.url));

const copy = (verb, folder, name) => {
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
    { stdio: 'pipe' },
  );
  console.log(`${verb} ${name}`);
};

/** Only "no such file" may be passed over: any other failure could leave a stale one in use. */
const fetchOptional = (folder, name) => {
  try {
    copy('get', folder, name);

    return [name];
  } catch (error) {
    if (!`${error.stdout}${error.stderr}`.includes('key does not exist'))
      throw error;
    console.warn(`The bucket has no ${name}`);

    return [];
  }
};

const push = () => {
  [
    ...FILES,
    ...OPTIONAL.filter((name) => existsSync(join(DATA, name))),
  ].forEach((name) => {
    copy('put', DATA, name);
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
    FILES.forEach((name) => {
      copy('get', arrivals, name);
    });
    const found = OPTIONAL.flatMap((name) => fetchOptional(arrivals, name));
    [...FILES, ...found].forEach((name) => {
      renameSync(join(arrivals, name), join(DATA, name));
    });
  } finally {
    rmSync(arrivals, { recursive: true, force: true });
  }
};

if (action === 'push') push();
else pull();
