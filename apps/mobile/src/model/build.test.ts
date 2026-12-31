import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCommit } from '../../../../scripts/commit.cjs';
import { commitLabel, commitUrl, versionLabel } from './build.ts';

const hash = '5867b42a1b2c3d4e5f60718293a4b5c6d7e8f901';

test('names the version, and the build number where there is one', () => {
  assert.equal(versionLabel('1.1.0', '3'), 'Version 1.1.0 (3)');
  assert.equal(versionLabel('1.1.0'), 'Version 1.1.0');
  assert.equal(versionLabel(null), 'Version unknown');
});

test('names the commit, and says when the files were not the same', () => {
  assert.equal(commitLabel({ hash, changed: false }), 'Commit 5867b42');
  assert.equal(
    commitLabel({ hash, changed: true }),
    'Commit 5867b42, with changes',
  );
  assert.equal(
    commitLabel({ hash, changed: null }),
    'Commit 5867b42, maybe with changes',
  );
  assert.equal(commitLabel(null), 'Commit unknown');
  assert.match(commitUrl({ hash, changed: false }), new RegExp(`${hash}$`));
});

test('takes the commit from the build server, or else from git', () => {
  assert.deepEqual(readCommit({ GITHUB_SHA: hash }), { hash, changed: false });
  assert.deepEqual(readCommit({ EAS_BUILD_GIT_COMMIT_HASH: hash }), {
    hash,
    changed: null,
  });
  assert.match(readCommit({})?.hash ?? '', /^[0-9a-f]{40,64}$/);
});
