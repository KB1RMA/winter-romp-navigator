import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import site from './index.ts';
import { byteRange } from './media.ts';
import { render } from './pages.ts';

const file = '0123456789';
const ASSETS = {
  fetch: () =>
    Promise.resolve(new Response(file, { headers: { ETag: '"v1"' } })),
} as unknown as Fetcher;
const env = {
  API_URL: 'https://api.test',
  MAP_URL: 'https://map.test',
  ASSETS,
};
const get = async (url: string, headers: Record<string, string> = {}) =>
  site.fetch(new Request(url, { headers }), env);

test('serves the landing page and the pages the store listings link to', async () => {
  const responses = await Promise.all(
    ['/', '/privacy', '/terms', '/support'].map((path) =>
      get(`https://site.test${path}`),
    ),
  );
  assert.deepEqual(
    responses.map(({ status }) => status),
    [200, 200, 200, 200],
  );
  assert.equal((await get('https://site.test/nothing')).status, 404);
  assert.equal((await get('https://site.test/constructor')).status, 404);
});

test('links to the account page on the API', () => {
  ['/', '/privacy', '/support'].forEach((path) => {
    const body = render(path, env) ?? '';
    assert.ok(body.includes('href="https://api.test/account"'), path);
    assert.ok(!body.includes('href="/account"'), path);
  });
});

test('gives every page the same header and footer', () => {
  const [first, ...others] = ['/', '/privacy', '/terms', '/support'].map(
    (path) => (render(path, env) ?? '').match(/<(header|footer)[ >].*<\/\1>/g),
  );
  const [top = '', bottom = ''] = first ?? [];
  assert.ok(top.includes('href="/"'));
  assert.ok(top.includes('href="https://map.test"'));
  assert.ok(bottom.includes('href="/terms"'));
  others.forEach((chrome) => {
    assert.deepEqual(chrome, first);
  });
});

test('says the year, and which build is running', () => {
  const commit = '0123456789abcdef0123456789abcdef01234567';
  const body = render('/', { ...env, COMMIT: commit }) ?? '';
  assert.ok(
    body.includes(`© ${String(new Date().getUTCFullYear())} No Whining`),
  );
  assert.ok(body.includes(`/commit/${commit}">Version `));
  assert.ok(body.includes('(0123456)'));
  assert.ok(!render('/', env)?.includes('/commit/'));
});

test('shows the support address, escaped', () => {
  const body = render('/support', {
    ...env,
    SUPPORT_EMAIL: 'help<@example.com',
  });
  assert.ok(body?.includes('mailto:help&lt;@example.com'));
});

test('sends www to the address without it', async () => {
  const response = await get('https://www.site.test/terms');
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('Location'), 'https://site.test/terms');
});

test('reads one byte range, and leaves anything else alone', () => {
  assert.deepEqual(
    ['bytes=0-1', 'bytes=4-', 'bytes=-3', 'bytes=8-99', 'bytes=-99'].map(
      (header) => byteRange(header, 10),
    ),
    [
      [0, 1],
      [4, 9],
      [7, 9],
      [8, 9],
      [0, 9],
    ],
  );
  assert.equal(byteRange('bytes=10-', 10), null);
  assert.equal(byteRange('bytes=-0', 10), null);
  assert.equal(byteRange('bytes=5-2', 10), undefined);
  assert.equal(byteRange('bytes=0-1,4-5', 10), undefined);
});

test('answers a range request for a video with that part', async () => {
  const url = 'https://site.test/media/walkthrough.mp4';
  const part = await get(url, { Range: 'bytes=2-4' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('Content-Range'), 'bytes 2-4/10');
  assert.equal(await part.text(), '234');
  assert.equal((await get(url, { Range: 'bytes=20-' })).status, 416);
  // A range of an older copy would splice two recordings together.
  const stale = await get(url, { Range: 'bytes=2-4', 'If-Range': '"v0"' });
  assert.equal(stale.status, 200);
  assert.equal(await stale.text(), file);
});

test('gives every page the icon, and has it where browsers look unasked', () => {
  ['/', '/privacy', '/terms', '/support'].forEach((path) => {
    assert.ok(render(path, env)?.includes('rel="icon" href="/icon.png"'), path);
  });
  assert.ok(existsSync(join(import.meta.dirname, '../public/favicon.ico')));
});

test('has every file the landing page names', () => {
  const names = [
    ...(render('/', env) ?? '').matchAll(
      /(?:(?:src|href|poster)=|url\()"\/([^"]+\.\w+)"/g,
    ),
  ].map(([, name]) => name);
  assert.ok(names.length >= 9);
  names.forEach((name = '') => {
    assert.ok(existsSync(join(import.meta.dirname, '../public', name)), name);
  });
});

// A file cached for a year under an old name would never be fetched again.
test('names each cached file after what is in it', () => {
  const media = join(import.meta.dirname, '../public/media');
  readdirSync(media).forEach((name) => {
    const [stem = '', , extension = ''] = name.split('.');
    const hash = createHash('sha256')
      .update(readFileSync(join(media, name)))
      .digest('hex')
      .slice(0, 8);
    assert.equal(name, `${stem}.${hash}.${extension}`);
  });
});

test('does not let a browser keep a video that is missing', async () => {
  const missing = {
    fetch: () =>
      Promise.resolve(
        new Response('Not found', {
          status: 404,
          headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
        }),
      ),
  } as unknown as Fetcher;
  const response = await site.fetch(
    new Request('https://site.test/media/gone.mp4'),
    { ...env, ASSETS: missing },
  );
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
