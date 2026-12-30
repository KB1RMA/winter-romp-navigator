// Puts the trail map where the phone apps and the web map download it from. See docs/map-pack.md.
// Usage, from apps/api: node scripts/publish-map.ts local|test|production [--sample]
// --sample publishes the made-up map, for screenshots. Never to production.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { env, execPath } from 'node:process';
import { unstable_readConfig as readConfig } from 'wrangler';
import { MAP_KEY, MapPack } from '../../../packages/shared/src/map.ts';

const root = join(import.meta.dirname, '../../..');
const PACK = join(root, 'data/romp-pack.json');
const ENVIRONMENTS = { local: '', test: 'test', production: '' };

const target = process.argv[2] ?? '';
if (!Object.hasOwn(ENVIRONMENTS, target))
  throw new Error('Say "local", "test" or "production"');
const local = target === 'local';
const sample = process.argv[3] === '--sample';
if (process.argv[3] && !sample) throw new Error('The only option is --sample');
if (sample && target === 'production')
  throw new Error('The sample map never goes to production');

// Optional, so say when it goes out without. The build stops if anything it needs is missing.
if (!local && !sample && !existsSync(join(root, 'data/romp-license.txt')))
  console.warn('Publishing without data/romp-license.txt');

const run = (command: string, args: string[], extra = {}) => {
  const { status } = spawnSync(command, args, {
    stdio: 'inherit',
    env: { ...env, ...extra },
  });
  if (status !== 0) process.exit(status ?? 1);
};

// Built again each time, so what goes out matches the files here. Only the real map may leave.
run(
  execPath,
  [join(root, 'scripts/build-trails.mjs')],
  sample ? { ROMP_SAMPLE_MAP: '1' } : local ? {} : { ROMP_MAP_REQUIRED: '1' },
);
MapPack.parse(JSON.parse(readFileSync(PACK, 'utf8')));

const config = readConfig({
  config: './wrangler.jsonc',
  env: ENVIRONMENTS[target as keyof typeof ENVIRONMENTS],
});
const bucket = config.r2_buckets.find(
  ({ binding }) => binding === 'MAP',
)?.bucket_name;
if (!bucket) throw new Error('wrangler.jsonc has no MAP bucket');

run('npx', [
  'wrangler',
  'r2',
  'object',
  'put',
  `${bucket}/${MAP_KEY}`,
  `--file=${PACK}`,
  '--content-type=application/json',
  local ? '--local' : '--remote',
]);
