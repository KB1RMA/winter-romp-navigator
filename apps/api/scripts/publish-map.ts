// Puts the trail map where the phone apps and the web map download it from. See docs/map-pack.md.
// Usage, from apps/api: node scripts/publish-map.ts local|test|production [options]
//   --name "..."          what people see this revision as. "2027 map", say, if left out
//   --sample              the made-up map, for screenshots. Never to production
//   --earlier <map pack>  offers an older map beside the latest one, which stays as it is
//   --withdraw <id>       stops offering a revision. Phones that have it keep it
//   --confirm <number>    how many trails the map has, which production asks for
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { env, execPath } from 'node:process';
import { parseArgs } from 'node:util';
import { unstable_readConfig as readConfig } from 'wrangler';
import {
  MAP_KEY,
  MAP_LIST_KEY,
  MapList,
  MapPack,
  mapRevisionKey,
  mapRevisionOf,
  NO_MAPS,
  withoutRevision,
} from '../../../packages/shared/src/map.ts';
import { planEarlier, planLatest, whyNotToProduction } from './mapRelease.ts';

const root = join(import.meta.dirname, '../../..');
const PACK = join(root, 'data/romp-pack.json');
const ENVIRONMENTS = { local: '', test: 'test', production: '' };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    sample: { type: 'boolean', default: false },
    earlier: { type: 'string' },
    withdraw: { type: 'string' },
    confirm: { type: 'string' },
  },
});
const { name, sample, earlier, withdraw, confirm } = values;
// An empty one, as from an unset variable, must not turn into publishing something else.
Object.entries(values).forEach(([option, value]) => {
  if (value === '') throw new Error(`--${option} is empty`);
});
const [target = '', ...rest] = positionals;
if (!Object.hasOwn(ENVIRONMENTS, target))
  throw new Error('Say "local", "test" or "production"');
if (rest.length > 0) throw new Error(`What is "${rest.join(' ')}"?`);
if (
  [sample || undefined, earlier, withdraw].filter(
    (option) => option !== undefined,
  ).length > 1
)
  throw new Error('Use one of --sample, --earlier and --withdraw at a time');
if (sample && target === 'production')
  throw new Error('The sample map never goes to production');
const local = target === 'local';
/** Every revision that went out from this computer. Ignored by git, like the files they come from. */
const KEPT = local ? tmpdir() : join(root, 'data/romp-maps');

const config = readConfig({
  config: './wrangler.jsonc',
  env: ENVIRONMENTS[target as keyof typeof ENVIRONMENTS],
});
const bucket = config.r2_buckets.find(
  ({ binding }) => binding === 'MAP',
)?.bucket_name;
if (!bucket) throw new Error('wrangler.jsonc has no MAP bucket');

const run = (command: string, args: string[], extra = {}) => {
  const { status } = spawnSync(command, args, {
    stdio: 'inherit',
    env: { ...env, ...extra },
  });
  if (status !== 0) process.exit(status ?? 1);
};

const objectArgs = (action: string, key: string, ...options: string[]) => [
  'wrangler',
  'r2',
  'object',
  action,
  `${bucket}/${key}`,
  ...options,
  local ? '--local' : '--remote',
];

const put = (key: string, file: string) => {
  run(
    'npx',
    objectArgs('put', key, `--file=${file}`, '--content-type=application/json'),
  );
};

/** What is stored, or null if there is nothing. Any other trouble stops here, before it can replace the list. */
const get = (key: string): unknown => {
  const { status, stdout, stderr } = spawnSync(
    'npx',
    objectArgs('get', key, '--pipe'),
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (status === 0) return JSON.parse(stdout);
  if (stderr.includes('The specified key does not exist')) return null;
  throw new Error(`Could not read ${key} from ${bucket}: ${stderr}`);
};

const putList = (list: MapList) => {
  const file = join(tmpdir(), `romp-map-list-${String(Date.now())}.json`);
  writeFileSync(file, JSON.stringify(MapList.parse(list)));
  put(MAP_LIST_KEY, file);
};

const getPack = (key: string) => {
  const found = get(key);

  return found === null ? null : MapPack.parse(found);
};

const list = MapList.parse(get(MAP_LIST_KEY) ?? NO_MAPS);

const withdrawRevision = (id: number) => {
  if (id === list.latest)
    throw new Error('That is the latest map. Publish another one first');
  if (!list.revisions.some((revision) => revision.id === id))
    throw new Error(
      `There is no such map. There are: ${list.revisions
        .map((revision) => `${String(revision.id)} (${revision.name})`)
        .join(', ')}`,
    );
  putList(withoutRevision(list, id));
  run('npx', objectArgs('delete', mapRevisionKey(id)));
};

const readPack = (file: string) =>
  MapPack.parse(JSON.parse(readFileSync(file, 'utf8')));

/** Built again each time, so what goes out matches the files here. Only the real map may leave. */
const build = () => {
  // Optional, so say when it goes out without. The build stops if anything it needs is missing.
  if (!local && !sample && !existsSync(join(root, 'data/romp-license.txt')))
    console.warn('Publishing without data/romp-license.txt');
  run(
    execPath,
    [join(root, 'scripts/build-trails.mjs')],
    sample ? { ROMP_SAMPLE_MAP: '1' } : local ? {} : { ROMP_MAP_REQUIRED: '1' },
  );

  return readPack(PACK);
};

/** Writes a copy to keep, and returns where. */
const keep = (pack: MapPack) => {
  mkdirSync(KEPT, { recursive: true });
  const file = join(
    KEPT,
    `${pack.sample ? 'sample-' : ''}${String(pack.builtAt)}.json`,
  );
  writeFileSync(file, JSON.stringify(pack));

  return file;
};

const publish = () => {
  const pack = earlier
    ? // npm runs this in apps/api, but the path is from where it was typed.
      readPack(resolve(env.INIT_CWD ?? '', earlier))
    : build();
  const live = getPack(MAP_KEY);
  const release = earlier
    ? planEarlier({ list, live, pack, name })
    : planLatest({
        list,
        live,
        newest:
          list.latest === null ? null : getPack(mapRevisionKey(list.latest)),
        pack,
        name,
      });

  if (!release.list && !release.latest) {
    console.log(`Nothing changed since the latest map on ${target}`);

    return;
  }

  const problem =
    target === 'production' ? whyNotToProduction(pack, live, confirm) : null;

  if (problem) {
    console.error(problem);
    process.exitCode = 1;

    return;
  }

  // What is live now can always be put back.
  if (live) keep(live);
  release.revisions.forEach((revision) => {
    put(mapRevisionKey(revision.builtAt), keep(revision));
  });
  if (release.list) putList(release.list);
  // The latest map last, so that it is never one that is not on the list.
  if (release.latest) put(MAP_KEY, keep(release.latest));
  console.log(
    `Published to ${target}: ${
      release.revisions
        .map((revision) => {
          const { id, name: title } = mapRevisionOf(revision);

          return `"${title}" (${String(id)})`;
        })
        .join(', ') || 'the rest of the last try'
    }. Kept in ${KEPT}`,
  );
};

if (withdraw === undefined) publish();
else withdrawRevision(Number(withdraw));
