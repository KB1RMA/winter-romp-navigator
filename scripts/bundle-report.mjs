/**
 * Tells Codecov what the two websites' Workers and the website's own files weigh. The web
 * map's own files are reported by its Vite build: see apps/web/vite.config.ts.
 *
 * Codecov has no plugin for Wrangler, so this builds each Worker without deploying it and
 * reports the sizes of the files. That gives totals and each file, not each module.
 *
 * Build both websites first: their Workers are deployed with those files. Uploads only from
 * GitHub Actions; anywhere else, or with --dry-run, it prints the sizes.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAndUploadReport } from '@codecov/bundle-analyzer';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = mkdtempSync(join(tmpdir(), 'bundle-report-'));
const dryRun =
  process.argv.includes('--dry-run') || process.env.GITHUB_ACTIONS !== 'true';

const buildWorker = (app) => {
  const directory = join(output, app);
  execFileSync(
    'npx',
    ['wrangler', 'deploy', '--dry-run', '--env=', `--outdir=${directory}`],
    { cwd: join(root, 'apps', app), stdio: 'inherit' },
  );

  return directory;
};

const report = async (bundleName, directory) => {
  const options = {
    enableBundleAnalysis: true,
    bundleName,
    dryRun,
    gitService: 'github',
    // As in apps/web/vite.config.ts.
    ...(process.env.ACTIONS_ID_TOKEN_REQUEST_URL
      ? { oidc: { useGitHubOIDC: true } }
      : {}),
    telemetry: false,
  };

  try {
    const stats = await createAndUploadReport([directory], options, {
      // Not uploaded to Cloudflare, or not part of what runs.
      ignorePatterns: ['*.map', 'README.md', '.DS_Store'],
    });
    const { assets } = JSON.parse(stats);
    const total = assets.reduce((sum, { size }) => sum + size, 0);
    const gzip = assets.reduce((sum, asset) => sum + asset.gzipSize, 0);
    console.log(`${bundleName}: ${total} bytes, ${gzip} gzipped`);
  } catch (error) {
    // A report that could not be sent is no reason to fail the build.
    console.log(`::warning::No bundle report for ${bundleName}: ${error}`);
  }
};

try {
  await report('site-worker', buildWorker('site'));
  await report('site-files', join(root, 'apps/site/dist/client'));
  await report('web-map-worker', buildWorker('web'));
} finally {
  rmSync(output, { recursive: true, force: true });
}
