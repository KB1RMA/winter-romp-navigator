// Puts the drone close-up where signed-in attendees' web map gets it from. See docs/web.md > The drone close-up.
// Usage, from apps/api: node scripts/publish-close-up.ts local|test|production
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exit } from 'node:process';
import { unstable_readConfig as readConfig } from 'wrangler';
import {
  CLOSE_UP_KEY,
  closeUpBytes,
  CloseUpPack,
} from '../../../packages/shared/src/map.ts';

const PACK = join(import.meta.dirname, '../../../data/drone/close-up.json');
const ENVIRONMENTS = { local: '', test: 'test', production: '' };

const target = process.argv[2] ?? '';
if (!Object.hasOwn(ENVIRONMENTS, target))
  throw new Error('Say "local", "test" or "production"');
const local = target === 'local';

if (!existsSync(PACK)) {
  // Most computers do not have it, and the map works without.
  if (!local) throw new Error('data/drone/close-up.json is missing');
  console.log('No drone close-up on this computer: the map goes without.');
  exit(0);
}

const pack = CloseUpPack.parse(JSON.parse(readFileSync(PACK, 'utf8')));
if (Buffer.from(pack.shapes, 'base64').length !== closeUpBytes(pack))
  throw new Error('The shapes are not as long as the close-up says');

const bucket = readConfig({
  config: './wrangler.jsonc',
  env: ENVIRONMENTS[target as keyof typeof ENVIRONMENTS],
}).r2_buckets.find(({ binding }) => binding === 'MAP')?.bucket_name;
if (!bucket) throw new Error('wrangler.jsonc has no MAP bucket');

const { status } = spawnSync(
  'npx',
  [
    'wrangler',
    'r2',
    'object',
    'put',
    `${bucket}/${CLOSE_UP_KEY}`,
    `--file=${PACK}`,
    '--content-type=application/json',
    local ? '--local' : '--remote',
  ],
  { stdio: 'inherit' },
);
exit(status ?? 1);
