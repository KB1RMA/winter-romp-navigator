import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byteRange, video } from './media.ts';

const URL = 'https://site.test/assets/walkthrough.mp4';
const file = '0123456789';
const answering = (response: () => Response) =>
  ({ fetch: () => Promise.resolve(response()) }) as unknown as Fetcher;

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
  const assets = answering(
    () => new Response(file, { headers: { ETag: '"v1"' } }),
  );
  const get = (headers: Record<string, string>) =>
    video(new Request(URL, { headers }), assets);
  const part = await get({ Range: 'bytes=2-4' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('Content-Range'), 'bytes 2-4/10');
  assert.equal(await part.text(), '234');
  assert.equal((await get({ Range: 'bytes=20-' })).status, 416);
  // A range of an older copy would splice two recordings together.
  const stale = await get({ Range: 'bytes=2-4', 'If-Range': '"v0"' });
  assert.equal(stale.status, 200);
  assert.equal(await stale.text(), file);
});

test('does not let a browser keep a video that is missing', async () => {
  const missing = answering(
    () =>
      new Response('Not found', {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      }),
  );
  const response = await video(new Request(URL), missing);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
