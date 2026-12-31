// Puts a version's changelog under "What to Test" in TestFlight. release-app.yml runs it once
// the build is sent. See docs/releases.md.
// Usage: node scripts/testflight-notes.mjs <version> <build number>
import { sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const API = 'https://api.appstoreconnect.apple.com/v1';
const LOCALE = 'en-US';
/** The most Apple takes, in bytes. */
const LONGEST = 4000;
const RETRY_MS = 30_000;
// Apple lists a build some minutes after it is sent, and has brief trouble now and then.
const TRIES = 60;
const PATIENCE_MS = 30_000;

/** Something that may be over soon, so it is worth asking again. */
class NotYet extends Error {}

const EMOJI =
  /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200D|\uFE0F/gu;

/** Without what Apple refuses in notes: emoji and `<`. */
const allowed = (text) =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('<', '‹')
    .replaceAll('>', '›')
    .replace(EMOJI, '');

const shorten = (text) =>
  Buffer.byteLength(text) > LONGEST
    ? // Three bytes for the ellipsis, and maybe a character cut in half.
      `${Buffer.from(text)
        .subarray(0, LONGEST - 3)
        .toString()
        .replace(/\uFFFD+$/, '')}…`
    : text;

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
      allowed(line)
        // The pull request and commit at the end mean nothing to testers.
        .replace(/(,? ((closes|refs) )?\(?\[[^\]]+\]\([^)]*\)\)?)+$/, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\*\*|`/g, '')
        .replace(/^#+ +/, '')
        .replace(/^\* /, '• '),
    )
    .join('\n')
    .replace(/\n{2,}/g, '\n\n')
    .replace(/\n\n•/g, '\n•')
    .trim();

  return shorten(notes);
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

export const createClient =
  (credentials, ask = fetch) =>
  async (path, { method = 'GET', data } = {}) => {
    const request = `${method} ${path.split('?')[0]}`;
    const response = await ask(`${API}${path}`, {
      method,
      signal: AbortSignal.timeout(PATIENCE_MS),
      headers: {
        authorization: `Bearer ${createToken(credentials)}`,
        ...(data ? { 'content-type': 'application/json' } : {}),
      },
      ...(data ? { body: JSON.stringify({ data }) } : {}),
    }).catch((error) => {
      throw new NotYet(`${request}: ${error.message}`);
    });
    if (response.status === 429 || response.status >= 500)
      throw new NotYet(`${request}: ${response.status}`);
    if (!response.ok)
      throw new Error(
        `${request}: ${response.status} ${await response.text()}`,
      );

    return (await response.json()).data;
  };

/** Writes the notes, in place of any that are there. So it can start over after any trouble. */
const tryToSave = async (call, { bundleId, version, number, notes }) => {
  const app = (
    await call(`/apps?${new URLSearchParams({ 'filter[bundleId]': bundleId })}`)
  ).find(({ attributes }) => attributes.bundleId === bundleId);
  if (!app) throw new Error(`App Store Connect has no app ${bundleId}`);

  const query = new URLSearchParams({
    'filter[app]': app.id,
    'filter[version]': number,
    'filter[preReleaseVersion.version]': version,
    'filter[preReleaseVersion.platform]': 'IOS',
  });
  const [build] = await call(`/builds?${query}`);
  if (!build) throw new NotYet('Apple does not list the build yet');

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

/** Saves the notes once Apple lists the build, and asks again after brief trouble. */
export const saveNotes = async (
  call,
  release,
  { tries = TRIES, pause = wait } = {},
) => {
  try {
    return await tryToSave(call, release);
  } catch (error) {
    if (!(error instanceof NotYet) || tries <= 1) throw error;
    console.log(`${error.message}. Trying again soon.`);
  }

  await pause(RETRY_MS);

  return saveNotes(call, release, { tries: tries - 1, pause });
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
