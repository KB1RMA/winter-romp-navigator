const { execFileSync } = require('node:child_process');

const git = (...args) =>
  execFileSync('git', args, {
    cwd: __dirname,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

/**
 * The commit a build is made from, or null where nothing says. Used by the phone apps' and the web
 * map's build settings. GitHub and EAS name it themselves, and build only what is committed.
 */
exports.readCommit = (env = process.env) => {
  const named = env.GITHUB_SHA || env.EAS_BUILD_GIT_COMMIT_HASH;
  if (named) return { hash: named, changed: false };

  try {
    return {
      hash: git('rev-parse', 'HEAD'),
      changed: git('status', '--porcelain') !== '',
    };
  } catch {
    // A copy of the files without the repository.
    return null;
  }
};
