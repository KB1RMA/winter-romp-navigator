import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createToken, notesFor, saveNotes } from './testflight-notes.mjs';

const CHANGELOG = `# Changelog

## [1.2.0](https://github.com/a/b/compare/v1.1.0...v1.2.0) (2027-01-02)


### Features

* **map:** show the \`version\` in About ([#72](https://github.com/a/b/issues/72)) ([abc1234](https://github.com/a/b/commit/abc1234))
* say more (with care) ([def5678](https://github.com/a/b/commit/def5678)), closes [#70](https://github.com/a/b/issues/70)


### Bug Fixes

* stop a crash ([#73](https://github.com/a/b/issues/73)) ([abc1235](https://github.com/a/b/commit/abc1235))

## 1.1.0 (2026-12-31)

### Features

* the first one
`;

test('takes one version from the changelog, as plain text', () => {
  assert.equal(
    notesFor(CHANGELOG, '1.2.0'),
    'Features\n• map: show the version in About\n• say more (with care)\n\nBug Fixes\n• stop a crash',
  );
  assert.equal(notesFor(CHANGELOG, '1.1.0'), 'Features\n• the first one');
  assert.throws(() => notesFor(CHANGELOG, '1.2'), /nothing about 1\.2/);
});

test('reads the real changelog', () => {
  const real = readFileSync(
    new URL('../apps/mobile/CHANGELOG.md', import.meta.url),
    'utf8',
  );
  assert.equal(
    notesFor(real, '1.1.0'),
    'Features\n• show extra 3D details in the phone apps',
  );
});

test('keeps within what Apple takes', () => {
  const long = `## 2.0.0 (2027-01-03)\n\n* ${'a'.repeat(5000)}\n`;
  assert.equal(notesFor(long, '2.0.0').length, 4000);
});

test('signs a token Apple can check', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const [header, payload, signature] = createToken(
    {
      key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
      keyId: 'KEY',
      issuerId: 'ISSUER',
    },
    1_000_000,
  ).split('.');
  assert.deepEqual(JSON.parse(Buffer.from(payload, 'base64url')), {
    iss: 'ISSUER',
    iat: 1000,
    exp: 1600,
    aud: 'appstoreconnect-v1',
  });
  assert.ok(
    verify(
      'sha256',
      Buffer.from(`${header}.${payload}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    ),
  );
});

/** Stands in for Apple. Lists the build only when asked for the `listed`th time. */
const createApple = ({ listed = 1, saved = [] } = {}) => {
  const calls = [];

  const call = (path, { method = 'GET', data } = {}) => {
    calls.push({ path, method, data });
    if (path.startsWith('/apps')) return Promise.resolve([{ id: 'app' }]);
    if (path.startsWith('/builds?'))
      return Promise.resolve(
        calls.filter((made) => made.path === path).length >= listed
          ? [{ id: 'build' }]
          : [],
      );

    return Promise.resolve(method === 'GET' ? saved : data);
  };

  return { call, calls };
};

const RELEASE = {
  bundleId: 'com.example.app',
  version: '1.2.0',
  number: '3',
  notes: 'New',
};
const pause = () => Promise.resolve();

test('waits for the build, then adds the notes to it', async () => {
  const { call, calls } = createApple({ listed: 3 });
  await saveNotes(call, RELEASE, { pause });
  const asked = new URLSearchParams(calls[1].path.split('?')[1]);
  assert.equal(asked.get('filter[version]'), '3');
  assert.equal(asked.get('filter[preReleaseVersion.version]'), '1.2.0');
  const { method, data } = calls.at(-1);
  assert.equal(method, 'POST');
  assert.deepEqual(data.attributes, { locale: 'en-US', whatsNew: 'New' });
  assert.equal(data.relationships.build.data.id, 'build');
});

test('replaces notes that are there, so it can run again', async () => {
  const { call, calls } = createApple({
    saved: [{ id: 'notes', attributes: { locale: 'en-US' } }],
  });
  await saveNotes(call, RELEASE, { pause });
  assert.equal(calls.at(-1).method, 'PATCH');
  assert.equal(calls.at(-1).path, '/betaBuildLocalizations/notes');
});

test('gives up on a build that never shows', async () => {
  const { call } = createApple({ listed: 9 });
  await assert.rejects(
    saveNotes(call, RELEASE, { tries: 3, pause }),
    /does not list the build/,
  );
});
