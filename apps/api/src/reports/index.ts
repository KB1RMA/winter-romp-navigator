import {
  cleanJpeg,
  ConfirmReport,
  NewReport,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_PIXELS,
  type ReportFeed,
  type SavedReport,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { fail, parseBody } from '../accounts/http';
import type { User } from '../accounts/sessions';
import {
  anySession,
  attendee,
  organizer,
  reporter,
  reporterHash,
  requireAllowedText,
} from '../guards';
import { PHOTO_STORAGE_BYTES, photoKey, photosOf } from './photos';
import {
  blockAuthor,
  blockedReports,
  confirmReport,
  deleteReport,
  everyReport,
  feedVersion,
  flaggedReports,
  flagReport,
  keepReport,
  photoBytes,
  reportFeed,
  reportOf,
  saveReport,
  setPhoto,
} from './store';

type ReportsApp = {
  Bindings: Env;
  Variables: { author: string; user: User; session: string };
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const reportId = (c: Context<ReportsApp>) => {
  const id = c.req.param('id') ?? '';
  if (!UUID.test(id)) throw fail(404, 'Report not found');

  return id;
};

const findReport = async (c: Context<ReportsApp>) => {
  const id = reportId(c);
  const found = await reportOf(c.env.DB, id);
  if (!found) throw fail(404, 'Report not found');

  return { id, ...found };
};

const findOwn = async (c: Context<ReportsApp>) => {
  const found = await findReport(c);
  if (found.author !== c.var.author)
    throw fail(403, 'Only whoever reported this can change it');

  return found;
};

const needPhotos = (c: Context<ReportsApp>) => {
  const photos = photosOf(c.env);
  if (!photos) throw fail(503, 'Photos are not set up yet');

  return photos;
};

/** The photo goes first. If that fails the report stays, and the person can try again. */
const remove = async (
  c: Context<ReportsApp>,
  { id, photo }: { id: string; photo: number },
) => {
  if (photo) await photosOf(c.env)?.delete(photoKey(id));
  await deleteReport(c.env.DB, id);

  return c.body(null, 204);
};

const sendPhoto = async (c: Context<ReportsApp>, id: string) => {
  const stored = await needPhotos(c).get(photoKey(id));
  if (!stored) throw fail(404, 'Photo not found');

  return c.body(stored.body, 200, {
    'Content-Type': 'image/jpeg',
    'X-Content-Type-Options': 'nosniff',
    // The app keeps its own copy, and deletes it when the report goes.
    'Cache-Control': 'private, no-store',
  });
};

/** What obstacles are like, as attendees see it. See docs/reports.md. */
export const reports = new Hono<ReportsApp>();

reports.get('/reports', attendee, async (c) => {
  const version = await feedVersion(c.env.DB);
  const photos = Boolean(photosOf(c.env));
  // Most phones are up to date most of the time.
  if (c.req.query('version') === String(version)) return c.body(null, 204);

  const blocker = await reporterHash(c);

  return c.json<ReportFeed>({
    version,
    photos,
    ...(await reportFeed(c.env.DB, version)),
    // Apart from the rest, which is the same for everyone and worked out once.
    ...(blocker ? { blocked: await blockedReports(c.env.DB, blocker) } : {}),
  });
});

reports.put('/reports/:id', attendee, reporter, async (c) => {
  const id = reportId(c);
  const report = await parseBody(c, NewReport);
  requireAllowedText(
    report.note,
    'name' in report.obstacle ? report.obstacle.name : undefined,
  );
  const before = await reportOf(c.env.DB, id);
  if (before && before.author !== c.var.author)
    throw fail(403, 'Only whoever reported this can change it');
  const obstacleId = await saveReport(c.env.DB, id, c.var.author, report);
  if (!obstacleId) throw fail(429, 'Too many reports, try again in an hour');

  return c.json<SavedReport>({ obstacleId });
});

reports.delete('/reports/:id', anySession, reporter, async (c) =>
  remove(c, await findOwn(c)),
);

reports.put('/reports/:id/photo', attendee, reporter, async (c) => {
  const { id } = await findOwn(c);
  const photos = needPhotos(c);
  if (Number(c.req.header('Content-Length') ?? 0) > PHOTO_MAX_BYTES)
    throw fail(400, 'This photo is too large');
  // The app has already removed all metadata. This does not depend on it.
  const photo = cleanJpeg(new Uint8Array(await c.req.arrayBuffer()));
  if (!photo) throw fail(400, 'This photo cannot be read');
  if (
    photo.bytes.length > PHOTO_MAX_BYTES ||
    Math.max(photo.width, photo.height) > PHOTO_MAX_PIXELS
  )
    throw fail(400, 'This photo is too large');
  if ((await photoBytes(c.env.DB)) + photo.bytes.length > PHOTO_STORAGE_BYTES)
    throw fail(409, 'There is no room for more photos');
  await photos.put(photoKey(id), photo.bytes, {
    httpMetadata: { contentType: 'image/jpeg' },
  });
  if (!(await setPhoto(c.env.DB, id, photo.bytes.length)))
    await photos.delete(photoKey(id));

  return c.body(null, 204);
});

reports.get('/reports/:id/photo', attendee, async (c) => {
  const { id, photo, hidden } = await findReport(c);
  if (!photo || hidden) throw fail(404, 'Photo not found');

  return sendPhoto(c, id);
});

reports.put('/reports/:id/confirmation', attendee, reporter, async (c) => {
  const { at } = await parseBody(c, ConfirmReport);
  const { id, author } = await findReport(c);
  if (author === c.var.author)
    throw fail(409, 'This is your own report. Send a new one instead');
  await confirmReport(c.env.DB, id, c.var.author, at);

  return c.body(null, 204);
});

reports.put('/reports/:id/flag', attendee, reporter, async (c) => {
  await flagReport(c.env.DB, (await findReport(c)).id, c.var.author);

  return c.body(null, 204);
});

reports.put('/reports/:id/block', attendee, reporter, async (c) => {
  const { id, author } = await findReport(c);
  if (author === c.var.author)
    throw fail(409, 'This is your own report, so there is nobody to block');
  await blockAuthor(c.env.DB, id, c.var.author);

  return c.body(null, 204);
});

// Organizers
reports.get('/organizer/reports', organizer('moderate'), async (c) =>
  c.json(await flaggedReports(c.env.DB)),
);

reports.get('/organizer/reports/all', organizer('moderate'), async (c) =>
  c.json(await everyReport(c.env.DB)),
);

reports.get('/organizer/reports/:id/photo', organizer('moderate'), async (c) =>
  sendPhoto(c, (await findReport(c)).id),
);

reports.post(
  '/organizer/reports/:id/keep',
  organizer('moderate'),
  async (c) => {
    await keepReport(c.env.DB, (await findReport(c)).id);

    return c.body(null, 204);
  },
);

reports.delete('/organizer/reports/:id', organizer('moderate'), async (c) =>
  remove(c, await findReport(c)),
);
