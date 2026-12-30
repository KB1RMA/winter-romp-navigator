import { env, exports } from 'cloudflare:workers';
import { CLOSE_UP_KEY, MAP_KEY } from '@romp/shared';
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

const closeUp = (headers: Record<string, string> = {}) =>
  exports.default.fetch(
    new Request('https://api.test/v1/map/close-up', {
      headers: { 'X-Session': session, ...headers },
    }),
  );

it('hands an attendee the drone close-up until it is taken away', async () => {
  expect((await closeUp()).status).toBe(404);
  await env.MAP.put(CLOSE_UP_KEY, '{"taken":"2023-02-17"}');

  const found = await closeUp();
  expect(found.status).toBe(200);
  expect(found.headers.get('Content-Type')).toBe('application/json');
  expect(found.headers.get('Cache-Control')).toBe('no-store');
  expect(await found.json()).toEqual({ taken: '2023-02-17' });

  await env.MAP.delete(CLOSE_UP_KEY);
  expect((await closeUp()).status).toBe(404);
});

it('refuses the close-up to someone who has not signed in or been let in', async () => {
  await env.MAP.put(CLOSE_UP_KEY, '{}');
  expect((await closeUp({ 'X-Session': '' })).status).toBe(403);
  const waiting = await closeUp({
    'X-Session': await sessionFor('waiting@example.com'),
  });
  expect(waiting.status).toBe(403);
  expect(await waiting.json()).toMatchObject({ reason: 'pending' });
});
