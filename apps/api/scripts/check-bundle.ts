// Builds both Workers the way a deploy does, and fails if anything of the pretend sign-ins in
// e2e/ is in them. See docs/accounts.md > Testing.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Each is in e2e/worker.ts or e2e/providers.ts. */
const PRETEND = ['/e2e/', 'fake-key', 'google-pat', 'Pretend '];

const bundle = (config: string, env: string) => {
  const directory = mkdtempSync(join(tmpdir(), 'romp-bundle-'));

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
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );

    return readdirSync(directory)
      .filter((name) => name.endsWith('.js'))
      .map((name) => readFileSync(join(directory, name), 'utf8'))
      .join('\n');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const pretendIn = (code: string) =>
  PRETEND.filter((mark) => code.includes(mark));

// First that the check can fail at all.
const present = pretendIn(bundle('e2e/wrangler.jsonc', ''));
const missed = PRETEND.filter((mark) => !present.includes(mark));
if (missed.length > 0)
  throw new Error(`Update PRETEND, e2e/ no longer has: ${missed.join(', ')}`);

const found = ['', 'test'].flatMap((env) =>
  pretendIn(bundle('wrangler.jsonc', env)).map(
    (mark) => `${env || 'production'}: ${mark}`,
  ),
);
if (found.length > 0)
  throw new Error(`Pretend sign-ins would be deployed. ${found.join(', ')}`);
console.log('No pretend sign-ins in either Worker');
