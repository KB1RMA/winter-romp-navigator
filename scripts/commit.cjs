const { execFileSync } = require('node:child_process');

const git = (...args) =>
  execFileSync('git', args, {
    cwd: __dirname,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

/** From the top of the repository. Notes and tools elsewhere do not change a build. */
const BUILT_FROM = [
  ':/apps',
  ':/packages',
  ':/scripts',
  ':/package.json',
  ':/package-lock.json',
];

/**
 * The commit a build is made from, or null where nothing says. Used by the phone apps' and the web
 * map's build settings.
 */
exports.readCommit = (env = process.env) => {
  // GitHub builds only what is committed. EAS is sent the files as they are, and cannot tell.
  if (env.GITHUB_SHA) return { hash: env.GITHUB_SHA, changed: false };
  if (env.EAS_BUILD_GIT_COMMIT_HASH)
    return { hash: env.EAS_BUILD_GIT_COMMIT_HASH, changed: null };

  try {
    return {
      hash: git('rev-parse', 'HEAD'),
      changed: git('status', '--porcelain', '--', ...BUILT_FROM) !== '',
    };
  } catch {
    // A copy of the files without the repository.
    return null;
  }
};
