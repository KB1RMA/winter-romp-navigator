// Puts a version's changelog under "What to Test" in TestFlight. release-app.yml runs it once
// the build is sent. See docs/releases.md.
// Usage: node scripts/testflight-notes.mjs <version> <build number>
import { sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const API = 'https://api.appstoreconnect.apple.com/v1';
const LOCALE = 'en-US';
/** The most Apple takes. */
const LONGEST = 4000;
const RETRY_MS = 30_000;
// Apple lists a build some minutes after it is sent.
const TRIES = 60;

/** A version's part of release-please's changelog, as plain text: TestFlight shows no Markdown. */
export const notesFor = (changelog, version) => {
  const part = changelog
    .split(/^## /m)
    .find(
      (text) =>
        text.startsWith(`[${version}]`) || text.startsWith(`${version} `),
    );
  if (!part) throw new Error(`The changelog has nothing about ${version}`);

  const notes = part
    .split('\n')
    .slice(1)
    .map((line) =>
      line
        // The pull request and commit at the end mean nothing to testers.
        .replace(/(,? (closes )?\(?\[[^\]]+\]\([^)]*\)\)?)+$/, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\*\*|`/g, '')
        .replace(/^#+ /, '')
        .replace(/^\* /, '• '),
    )
    .join('\n')
    .replace(/\n{2,}/g, '\n\n')
    .replace(/\n\n•/g, '\n•')
    .trim();

  return notes.length > LONGEST ? `${notes.slice(0, LONGEST - 1)}…` : notes;
};

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/** What Apple wants with each request. It lasts 10 minutes, so make a new one each time. */
export const createToken = ({ key, keyId, issuerId }, now = Date.now()) => {
  const issued = Math.floor(now / 1000);
  const content = [
    encode({ alg: 'ES256', kid: keyId, typ: 'JWT' }),
    encode({
      iss: issuerId,
      iat: issued,
      exp: issued + 600,
      aud: 'appstoreconnect-v1',
    }),
  ].join('.');
  const signature = sign('sha256', Buffer.from(content), {
    key,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');

  return `${content}.${signature}`;
};

const createClient =
  (credentials) =>
  async (path, { method = 'GET', data } = {}) => {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${createToken(credentials)}`,
        ...(data ? { 'content-type': 'application/json' } : {}),
      },
      ...(data ? { body: JSON.stringify({ data }) } : {}),
    });
    if (!response.ok)
      throw new Error(
        `${method} ${path.split('?')[0]}: ${response.status} ${await response.text()}`,
      );

    return (await response.json()).data;
  };

const findBuild = async (call, query, tries, pause) => {
  const [build] = await call(`/builds?${query}`);
  if (build) return build;
  if (tries <= 1) throw new Error('Apple does not list the build yet');
  console.log('Apple does not list the build yet. Asking again soon.');
  await pause(RETRY_MS);

  return findBuild(call, query, tries - 1, pause);
};

/** Writes the notes, in place of any that are there. */
export const saveNotes = async (
  call,
  { bundleId, version, number, notes },
  { tries = TRIES, pause = wait } = {},
) => {
  const [app] = await call(
    `/apps?${new URLSearchParams({ 'filter[bundleId]': bundleId })}`,
  );
  if (!app) throw new Error(`App Store Connect has no app ${bundleId}`);

  const build = await findBuild(
    call,
    new URLSearchParams({
      'filter[app]': app.id,
      'filter[version]': number,
      'filter[preReleaseVersion.version]': version,
      'filter[preReleaseVersion.platform]': 'IOS',
    }),
    tries,
    pause,
  );
  const saved = (await call(`/builds/${build.id}/betaBuildLocalizations`)).find(
    ({ attributes }) => attributes.locale === LOCALE,
  );

  return saved
    ? call(`/betaBuildLocalizations/${saved.id}`, {
        method: 'PATCH',
        data: {
          type: 'betaBuildLocalizations',
          id: saved.id,
          attributes: { whatsNew: notes },
        },
      })
    : call('/betaBuildLocalizations', {
        method: 'POST',
        data: {
          type: 'betaBuildLocalizations',
          attributes: { locale: LOCALE, whatsNew: notes },
          relationships: {
            build: { data: { type: 'builds', id: build.id } },
          },
        },
      });
};

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

if (import.meta.main) {
  const [version, number] = process.argv.slice(2);
  const { KEY: key, KEY_ID: keyId, ISSUER_ID: issuerId } = process.env;
  if (!version || !number || !key || !keyId || !issuerId)
    throw new Error(
      'Needs a version, a build number, and KEY, KEY_ID and ISSUER_ID',
    );

  const notes = notesFor(await read('apps/mobile/CHANGELOG.md'), version);
  const { expo } = JSON.parse(await read('apps/mobile/app.json'));
  await saveNotes(createClient({ key, keyId, issuerId }), {
    bundleId: expo.ios.bundleIdentifier,
    version,
    number,
    notes,
  });
  console.log(`Saved for ${version} (${number}):\n\n${notes}`);
}
