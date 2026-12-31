import { env, exports } from 'cloudflare:workers';
import {
  CLOSE_UP_KEY,
  MAP_KEY,
  MAP_LIST_KEY,
  mapRevisionKey,
  mapRevisionOf,
  NO_MAPS,
  withoutRevision,
  withRevision,
} from '@romp/shared';
import { beforeAll, expect, it } from 'vitest';
import { sessionFor, signedInDatabase } from './session';

let session = '';
beforeAll(async () => {
  session = await signedInDatabase();
});

const download = (headers: Record<string, string> = {}, path = 'map') =>
  exports.default.fetch(
    new Request(`https://api.test/v1/${path}`, {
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

it('offers each revision', async () => {
  const none = await download({}, 'maps');
  expect(await none.json()).toEqual(NO_MAPS);

  const list = withRevision(NO_MAPS, { id: 5, name: '2025 map' }, true);
  await env.MAP.put(MAP_LIST_KEY, JSON.stringify(list));
  await env.MAP.put(mapRevisionKey(5), '{"builtAt":5}');
  expect(await (await download({}, 'maps')).json()).toEqual(list);
  expect(await (await download({}, 'maps/5')).text()).toBe('{"builtAt":5}');
  expect((await download({}, 'maps/6')).status).toBe(404);
  // Not a way to anything else in the bucket.
  expect((await download({}, 'maps/list')).status).toBe(404);
});

it('keeps every revision from anyone who is not let in', async () => {
  const headers = { 'X-Session': '' };
  expect((await download(headers, 'maps')).status).toBe(403);
  expect((await download(headers, 'maps/5')).status).toBe(403);
});

it('lists revisions newest first, whichever was published last', () => {
  const newer = { id: 7, name: '2027 map' };
  const older = { id: 5, name: '2025 map' };
  const list = withRevision(withRevision(NO_MAPS, newer, true), older, false);
  expect(list).toEqual({ latest: 7, revisions: [newer, older] });
  expect(withRevision(list, older, false)).toEqual(list);
  expect(withoutRevision(list, 5).revisions).toEqual([newer]);
});

it('names a map after its year unless it has a name', () => {
  const history = [2025, 2027].map((year) => ({
    year,
    trails: { type: 'FeatureCollection' as const, features: [] },
  }));
  expect(mapRevisionOf({ builtAt: 5, history }).name).toBe('2027 map');
  expect(mapRevisionOf({ builtAt: 5, history, sample: true }).name).toBe(
    'Sample map',
  );
  expect(mapRevisionOf({ builtAt: 5, history, name: 'Fixed' }).name).toBe(
    'Fixed',
  );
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

  const etag = found.headers.get('ETag') ?? '';
  expect((await closeUp({ 'If-None-Match': etag })).status).toBe(304);
  await env.MAP.put(CLOSE_UP_KEY, '{"taken":"2024-02-17"}');
  expect((await closeUp({ 'If-None-Match': etag })).status).toBe(200);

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
