/**
 * Runs every unit test with coverage, and writes one LCOV report per suite to
 * coverage/<suite>/lcov.info. CI uploads each to Codecov under a flag of that name.
 *
 * The suites are the ones `npm test` runs. Node's run from the repository root, so that the
 * paths in their reports are the repository's.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const nodeSuites = {
  scripts: 'scripts/*.test.mjs',
  mobile: 'apps/mobile/src/**/*.test.ts',
  web: 'apps/web/worker/*.test.ts',
  site: 'apps/site/src/*.test.ts',
  shared: 'packages/shared/src/*.test.ts',
};

const run = (command, args) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit' });

rmSync(new URL('../coverage', import.meta.url), {
  recursive: true,
  force: true,
});

Object.entries(nodeSuites).forEach(([suite, tests]) => {
  mkdirSync(new URL(`../coverage/${suite}`, import.meta.url), {
    recursive: true,
  });
  run(process.execPath, [
    '--test',
    '--experimental-test-coverage',
    '--test-coverage-exclude=**/*.test.*',
    '--test-coverage-exclude=**/node_modules/**',
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    `--test-reporter-destination=coverage/${suite}/lcov.info`,
    tests,
  ]);
});

// The API's tests run inside workerd, which has no V8 coverage: see apps/api/vitest.config.ts.
run('npm', ['test', '-w', 'apps/api', '--', '--coverage']);
