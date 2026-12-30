import {
  CLOSE_UP_KEY,
  MAP_KEY,
  MAP_LIST_KEY,
  mapRevisionKey,
  NO_MAPS,
} from '@romp/shared';
import { Hono } from 'hono';
import { fail } from './accounts/http';
import { attendee } from './guards';

/** Cloudflare marks an ETag as weak when it compresses the answer. */
const strong = (etag: string) => etag.replace(/^W\//, '');

/** The trail map, for attendees only. See docs/map-pack.md. */
export const map = new Hono<{ Bindings: Env }>();

/** Answers with one map, or only that nothing changed. */
const serve = async (
  { MAP }: Env,
  request: Request,
  key: string,
  missing: string,
) => {
  const stored = await MAP.head(key);
  if (!stored) throw fail(404, missing);
  // The app keeps its own copy, so no cache along the way should keep another.
  const headers = { ETag: stored.httpEtag, 'Cache-Control': 'no-store' };
  if (strong(request.headers.get('If-None-Match') ?? '') === stored.httpEtag)
    return new Response(null, { status: 304, headers });
  const found = await MAP.get(key);
  if (!found) throw fail(404, missing);

  return new Response(found.body, {
    headers: {
      ...headers,
      // Not the one above: it may have been replaced in between.
      ETag: found.httpEtag,
      'Content-Type': 'application/json',
    },
  });
};

/** The latest map. */
map.get('/map', attendee, (c) =>
  serve(c.env, c.req.raw, MAP_KEY, 'No trail map has been published yet'),
);

/** Which revisions there are, as the publishing script wrote it. */
map.get('/maps', attendee, async (c) => {
  const found = await c.env.MAP.get(MAP_LIST_KEY);

  return c.json(found ? await found.json() : NO_MAPS, 200, {
    'Cache-Control': 'no-store',
  });
});

/** One revision. */
map.get('/maps/:id', attendee, (c) =>
  serve(
    c.env,
    c.req.raw,
    mapRevisionKey(Number(c.req.param('id'))),
    'This map is no longer available',
  ),
);

/** The drone close-up, which shows attendees' trucks, so it is for attendees only too. */
map.get('/map/close-up', attendee, async (c) => {
  const found = await c.env.MAP.get(CLOSE_UP_KEY);
  if (!found) throw fail(404, 'There is no close-up');

  return c.body(found.body, 200, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
  });
});
