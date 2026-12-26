// Creates the buckets for report photos and the trail map if they are missing.
// See docs/reports.md > Setting up photos, and docs/map-pack.md.
// Usage, from apps/api: node scripts/ensure-bucket.ts [--env test]
import { spawnSync } from 'node:child_process';
import { env } from 'node:process';
import { parseArgs } from 'node:util';
import { unstable_readConfig as readConfig } from 'wrangler';
import { bucketHelp, ensureBucket } from './photo-bucket.ts';

const { values } = parseArgs({
  options: { env: { type: 'string', default: '' } },
});
const config = readConfig({ config: './wrangler.jsonc', env: values.env });

const wrangler = (...args: string[]) => {
  const { status, stdout, stderr } = spawnSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
  });

  return { ok: status === 0, output: `${stdout}${stderr}` };
};

const PURPOSES = { PHOTOS: 'report photos', MAP: 'the trail map' };

if (config.r2_buckets.length === 0)
  console.log('No buckets in wrangler.jsonc: no photos and no map download.');

config.r2_buckets.forEach(({ binding, bucket_name: bucket }) => {
  if (!bucket) return;
  const purpose = PURPOSES[binding as keyof typeof PURPOSES];

  try {
    console.log(`${bucket}: ${ensureBucket(bucket, wrangler, purpose)}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    // GitHub shows this on the run's summary page. It needs line breaks written this way.
    if (env.GITHUB_ACTIONS)
      console.log(
        `::error::${bucketHelp(bucket, purpose).replaceAll('\n', '%0A')}`,
      );
    process.exitCode = 1;
  }
});
