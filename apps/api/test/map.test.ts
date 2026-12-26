import { env, exports } from 'cloudflare:workers';
import { MAP_KEY } from '@romp/shared';
import { beforeAll, expect, it } from 'vitest';
import { signedInDatabase } from './session';

let session = '';
beforeAll(async () => {
  session = await signedInDatabase();
});

const download = (headers: Record<string, string> = {}) =>
  exports.default.fetch(
    new Request('https://api.test/v1/map', {
      headers: {
        'X-Event-Code': env.EVENT_CODE,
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

it('refuses someone without the event code or a sign-in', async () => {
  await publish('{}');
  const wrongCode = await download({ 'X-Event-Code': 'nope' });
  expect(wrongCode.status).toBe(401);
  const signedOut = await download({ 'X-Session': '' });
  expect(signedOut.status).toBe(403);
});
