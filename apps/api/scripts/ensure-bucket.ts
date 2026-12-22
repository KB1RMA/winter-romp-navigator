// Creates the bucket for report photos if it is missing. See docs/reports.md > Setting up photos.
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
const bucket = config.r2_buckets.find(
  ({ binding }) => binding === 'PHOTOS',
)?.bucket_name;

const wrangler = (...args: string[]) => {
  const { status, stdout, stderr } = spawnSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
  });

  return { ok: status === 0, output: `${stdout}${stderr}` };
};

if (bucket) {
  try {
    console.log(`${bucket}: ${ensureBucket(bucket, wrangler)}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    // GitHub shows this on the run's summary page. It needs line breaks written this way.
    if (env.GITHUB_ACTIONS)
      console.log(`::error::${bucketHelp(bucket).replaceAll('\n', '%0A')}`);
    process.exitCode = 1;
  }
} else {
  console.log('No bucket in wrangler.jsonc: reports are without photos.');
}
