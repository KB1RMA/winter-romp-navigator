// Fails if a Worker is missing a secret it cannot run without. Goes before the migrations, which
// would otherwise leave the version that is live with a database made for the next one.
// Usage, from apps/api: node scripts/check-secrets.ts [--env test]
import { spawnSync } from 'node:child_process';
import { env } from 'node:process';
import { parseArgs } from 'node:util';
import { unstable_readConfig as readConfig } from 'wrangler';

const { values } = parseArgs({
  options: { env: { type: 'string', default: '' } },
});
const { secrets } = readConfig({
  config: './wrangler.jsonc',
  env: values.env,
});
const { status, stdout, stderr } = spawnSync(
  'npx',
  ['wrangler', 'secret', 'list', `--env=${values.env}`, '--format', 'json'],
  { encoding: 'utf8' },
);

const missing =
  status === 0
    ? (secrets?.required ?? []).filter(
        (name) =>
          !(JSON.parse(stdout) as { name: string }[]).some(
            (secret) => secret.name === name,
          ),
      )
    : [];
const problem =
  status !== 0
    ? `Could not list the secrets: ${stderr.trim()}`
    : missing.length > 0
      ? `Set ${missing.join(', ')} first, with: npx wrangler secret put <NAME> --env="${values.env}"`
      : null;

if (problem) {
  console.error(problem);
  if (env.GITHUB_ACTIONS)
    console.log(`::error::${problem.replaceAll('\n', '%0A')}`);
  process.exitCode = 1;
} else {
  console.log('Every required secret is set');
}
