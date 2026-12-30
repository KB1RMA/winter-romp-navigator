import {
  CLOSE_UP_FILES,
  closeUpKey,
  isCloseUpFile,
  MAP_KEY,
} from '@romp/shared';
import { Hono } from 'hono';
import { fail } from './accounts/http';
import { attendee } from './guards';

/** Cloudflare marks an ETag as weak when it compresses the answer. */
const strong = (etag: string) => etag.replace(/^W\//, '');

/** The trail map, for attendees only. See docs/map-pack.md. */
export const map = new Hono<{ Bindings: Env }>();

map.get('/map', attendee, async (c) => {
  const stored = await c.env.MAP.head(MAP_KEY);
  if (!stored) throw fail(404, 'No trail map has been published yet');
  // The app keeps its own copy, so no cache along the way should keep another.
  const headers = { ETag: stored.httpEtag, 'Cache-Control': 'no-store' };
  if (strong(c.req.header('If-None-Match') ?? '') === stored.httpEtag)
    return c.body(null, 304, headers);
  const found = await c.env.MAP.get(MAP_KEY);
  if (!found) throw fail(404, 'No trail map has been published yet');

  return c.body(found.body, 200, {
    ...headers,
    // Not the one above: it may have been replaced in between.
    ETag: found.httpEtag,
    'Content-Type': 'application/json',
  });
});

/** The drone close-up, which shows attendees' trucks, so it is for attendees only too. */
map.get('/map/close-up/:file', attendee, async (c) => {
  const name = c.req.param('file');
  const found = isCloseUpFile(name)
    ? await c.env.MAP.get(closeUpKey(name))
    : null;
  if (!found || !isCloseUpFile(name)) throw fail(404, 'There is no close-up');

  return c.body(found.body, 200, {
    'Cache-Control': 'no-store',
    'Content-Type': CLOSE_UP_FILES[name],
  });
});
