// Builds every Worker the way a deploy does, and fails if one contains a file only tests use, or
// a setting that would let someone in. See docs/accounts.md > Testing.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { unstable_readConfig as readConfig } from 'wrangler';

const TEST_FILE = /(^|\/)(e2e|test)\/|\.test\.ts$/;
/** Each belongs on one computer, or in a secret that never enters the repository. */
const FORBIDDEN_VARS = [
  'LOG_EMAILS',
  'REVIEW_EMAIL',
  'REVIEW_CODE',
  'ACCESS_OFF',
  'AUTH_SECRET',
  'ADMIN_TOKEN',
  'EVENT_CODE',
];

/** Every file that went into a Worker, as esbuild lists them. */
const filesIn = (config: string, env: string) => {
  const directory = mkdtempSync(join(tmpdir(), 'romp-bundle-'));
  const metafile = join(directory, 'meta.json');

  try {
    execFileSync(
      'npx',
      [
        'wrangler',
        'deploy',
        '--dry-run',
        '-c',
        config,
        `--env=${env}`,
        '--outdir',
        directory,
        '--metafile',
        metafile,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const { inputs } = JSON.parse(readFileSync(metafile, 'utf8')) as {
      inputs: Record<string, unknown>;
    };

    return Object.keys(inputs)
      .filter((file) => !file.includes('node_modules'))
      .map((file) => resolve(dirname(config), file));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const testFilesIn = (config: string, env: string) =>
  filesIn(config, env).filter((file) => TEST_FILE.test(file));

// First that the check can fail at all.
if (testFilesIn('e2e/wrangler.jsonc', '').length === 0)
  throw new Error('This check no longer recognizes the files in e2e/');

const WEB = '../web/wrangler.jsonc';
const configs = [
  'wrangler.jsonc',
  // Its Worker cannot be built without the map's files, which `npm run build` makes.
  ...(existsSync('../web/dist') ? [WEB] : []),
];
if (configs.length === 1)
  console.warn('Skipped the web map: run `npm run build` first');

const problems = configs.flatMap((config) =>
  ['', 'test'].flatMap((env) => {
    const { vars } = readConfig({ config, env });

    return [
      ...testFilesIn(config, env),
      ...FORBIDDEN_VARS.filter((name) => name in vars),
    ].map((problem) => `${config} ${env || 'production'}: ${problem}`);
  }),
);
if (problems.length > 0)
  throw new Error(`These must not be deployed:\n${problems.join('\n')}`);
console.log(`Nothing from tests in ${configs.join(' or ')}`);
