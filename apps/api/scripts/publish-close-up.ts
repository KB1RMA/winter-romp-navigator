// Puts the drone close-up where signed-in attendees' web map gets it from. See docs/web.md > The drone close-up.
// Usage, from apps/api: node scripts/publish-close-up.ts local|test|production
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { exit } from 'node:process';
import { unstable_readConfig as readConfig } from 'wrangler';
import {
  CLOSE_UP_FILES,
  CloseUpAbout,
  closeUpBytes,
  closeUpKey,
} from '../../../packages/shared/src/map.ts';

const FOLDER = join(import.meta.dirname, '../../../data/drone');
const ENVIRONMENTS = { local: '', test: 'test', production: '' };

const target = process.argv[2] ?? '';
if (!Object.hasOwn(ENVIRONMENTS, target))
  throw new Error('Say "local", "test" or "production"');
const local = target === 'local';

const files = Object.entries(CLOSE_UP_FILES).map(([name, type]) => ({
  name,
  type,
  path: join(FOLDER, name),
}));
const missing = files.filter(({ path }) => !existsSync(path));

if (missing.length > 0) {
  const names = missing.map(({ name }) => name).join(', ');
  // Most computers do not have the pictures, and the map works without them.
  if (!local) throw new Error(`data/drone is missing ${names}`);
  console.log('No drone close-up on this computer: the map goes without.');
  exit(0);
}

const about = CloseUpAbout.parse(
  JSON.parse(readFileSync(join(FOLDER, 'clearing.json'), 'utf8')),
);
if (statSync(join(FOLDER, 'clearing.bin')).size !== closeUpBytes(about))
  throw new Error('clearing.bin does not match clearing.json');

const bucket = readConfig({
  config: './wrangler.jsonc',
  env: ENVIRONMENTS[target as keyof typeof ENVIRONMENTS],
}).r2_buckets.find(({ binding }) => binding === 'MAP')?.bucket_name;
if (!bucket) throw new Error('wrangler.jsonc has no MAP bucket');

// The description goes last: the web map looks for it first, and shows nothing without it.
files
  .toSorted(
    (a, b) =>
      Number(a.name.endsWith('.json')) - Number(b.name.endsWith('.json')),
  )
  .forEach(({ name, type, path }) => {
    const { status } = spawnSync(
      'npx',
      [
        'wrangler',
        'r2',
        'object',
        'put',
        `${bucket}/${closeUpKey(name)}`,
        `--file=${path}`,
        `--content-type=${type}`,
        local ? '--local' : '--remote',
      ],
      { stdio: 'inherit' },
    );
    if (status !== 0) exit(status ?? 1);
  });
