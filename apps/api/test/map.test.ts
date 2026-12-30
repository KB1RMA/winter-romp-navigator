import { env, exports } from 'cloudflare:workers';
import { closeUpKey, MAP_KEY } from '@romp/shared';
import { beforeAll, expect, it } from 'vitest';
import { sessionFor, signedInDatabase } from './session';

let session = '';
beforeAll(async () => {
  session = await signedInDatabase();
});

const download = (headers: Record<string, string> = {}) =>
  exports.default.fetch(
    new Request('https://api.test/v1/map', {
      headers: {
        'X-Session': session,
        ...headers,
      },
    }),
  );

const publish = (pack: string) => env.MAP.put(MAP_KEY, pack);

it('says when nothing has been published', async () => {
  const response = await download();
  expect(response.status).toBe(404);
});

it('hands an attendee the map, and only a newer one after that', async () => {
  await publish('{"version":1}');
  const first = await download();
  expect(first.status).toBe(200);
  expect(first.headers.get('Cache-Control')).toBe('no-store');
  expect(await first.text()).toBe('{"version":1}');
  const etag = first.headers.get('ETag') ?? '';

  const again = await download({ 'If-None-Match': etag });
  expect(again.status).toBe(304);
  // As Cloudflare sends it after compressing.
  const weak = await download({ 'If-None-Match': `W/${etag}` });
  expect(weak.status).toBe(304);

  await publish('{"version":2}');
  const newer = await download({ 'If-None-Match': etag });
  expect(newer.status).toBe(200);
  expect(await newer.text()).toBe('{"version":2}');
});

it('refuses someone who has not signed in or been let in', async () => {
  await publish('{}');
  const signedOut = await download({ 'X-Session': '' });
  expect(signedOut.status).toBe(403);
  const waiting = await download({
    'X-Session': await sessionFor('waiting@example.com'),
  });
  expect(await waiting.json()).toMatchObject({ reason: 'pending' });
});

const closeUp = (file: string, headers: Record<string, string> = {}) =>
  exports.default.fetch(
    new Request(`https://api.test/v1/map/close-up/${file}`, {
      headers: { 'X-Session': session, ...headers },
    }),
  );

it('hands an attendee the drone close-up, and nothing else in the bucket', async () => {
  expect((await closeUp('clearing.webp')).status).toBe(404);
  await env.MAP.put(closeUpKey('clearing.webp'), 'picture');
  await env.MAP.put(closeUpKey('notes.txt'), 'private');
  await publish('{}');

  const found = await closeUp('clearing.webp');
  expect(found.status).toBe(200);
  expect(found.headers.get('Content-Type')).toBe('image/webp');
  expect(found.headers.get('Cache-Control')).toBe('no-store');
  expect(await found.text()).toBe('picture');

  const others = await Promise.all(
    ['notes.txt', 'toString', `..%2F${MAP_KEY}`].map((file) => closeUp(file)),
  );
  expect(others.map(({ status }) => status)).toEqual([404, 404, 404]);
});

it('refuses the close-up to someone who has not signed in or been let in', async () => {
  await env.MAP.put(closeUpKey('clearing.webp'), 'picture');
  const signedOut = await closeUp('clearing.webp', { 'X-Session': '' });
  expect(signedOut.status).toBe(403);
  const waiting = await closeUp('clearing.webp', {
    'X-Session': await sessionFor('waiting@example.com'),
  });
  expect(waiting.status).toBe(403);
  expect(await waiting.json()).toMatchObject({ reason: 'pending' });
});
