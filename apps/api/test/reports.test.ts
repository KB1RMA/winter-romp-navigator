import {
  cleanJpeg,
  type FlaggedReport,
  LANGUAGE_REFUSAL,
  PHOTO_MAX_BYTES,
  type ReportFeed,
  type SavedReport,
} from '@romp/shared';
import {
  createExecutionContext,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import worker from '../src';
import { purge } from '../src/accounts';
import { photoKey, purgePhotos } from '../src/reports/photos';
import { jpeg, segment } from './jpeg';
import { signedInDatabase } from './session';

const DAY_MS = 24 * 60 * 60_000;
const ANN = 'a'.repeat(64);
const BEN = 'b'.repeat(64);
const CAT = 'c'.repeat(64);
const SPOT = { lat: 44.61, lon: -69.465 };

const limit = vi.fn<() => Promise<{ success: boolean }>>();

type Options = {
  body?: unknown;
  bytes?: Uint8Array<ArrayBuffer>;
  as?: string;
  key?: string;
  event?: string;
  session?: string;
  env?: Partial<Env>;
};

const call = async (method: string, path: string, options: Options = {}) => {
  const ctx = createExecutionContext();
  const { bytes, body } = options;
  const response = await worker.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'X-Event-Code': options.event ?? 'test-event',
        'X-Session': options.session ?? session,
        ...(options.as ? { 'X-Reporter': options.as } : {}),
        ...(options.key ? { Authorization: `Bearer ${options.key}` } : {}),
      },
      body: bytes ?? (body === undefined ? null : JSON.stringify(body)),
    }),
    { ...env, GUESS_LIMIT: { limit }, ...options.env },
    ctx,
  );
  await waitOnExecutionContext(ctx);

  return response;
};

const newId = () => crypto.randomUUID();

const send = async (as: string, changes: object = {}, id: string = newId()) => {
  const response = await call('PUT', `/reports/${id}`, {
    as,
    body: {
      obstacle: { placeId: 'big-rock' },
      condition: 'hard',
      at: Date.now(),
      ...changes,
    },
  });

  return { id, status: response.status, response };
};

const feed = async () => (await call('GET', '/reports')).json<ReportFeed>();
const find = async (id: string) =>
  (await feed()).reports.find((report) => report.id === id);
const act = (as: string, method: string, path: string, body?: unknown) =>
  call(method, `/reports/${path}`, { as, body });
const organize = (method: string, path: string) =>
  call(method, `/organizer/reports${path}`, { key: 'test-organizer' });
const addPhoto = (as: string, id: string, options: Options = {}) =>
  call('PUT', `/reports/${id}/photo`, { as, bytes: jpeg(), ...options });

let session = '';
beforeAll(async () => {
  session = await signedInDatabase();
});
beforeEach(async () => {
  limit.mockResolvedValue({ success: true });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM reports'),
    env.DB.prepare('DELETE FROM report_blocks'),
    env.DB.prepare('DELETE FROM obstacles'),
    env.DB.prepare(
      "UPDATE settings SET value = CAST(value AS INTEGER) + 1 WHERE key = 'reports_version'",
    ),
  ]);
});
afterEach(() => vi.restoreAllMocks());

describe('reading reports', () => {
  it('is for attendees only', async () => {
    const { id } = await send(ANN);
    await addPhoto(ANN, id);
    const paths = ['/reports', `/reports/${id}/photo`];
    const statuses = async (options: Options) =>
      Promise.all(
        paths.map(async (path) => (await call('GET', path, options)).status),
      );
    expect(await statuses({ event: 'nope' })).toEqual([401, 401]);
    expect(await statuses({})).toEqual([200, 200]);

    await env.DB.prepare(
      "UPDATE settings SET value = 'registered' WHERE key = 'access'",
    ).run();
    expect(await statuses({})).toEqual([403, 403]);
    expect((await send(ANN)).status).toBe(403);
    await env.DB.prepare(
      "UPDATE settings SET value = 'open' WHERE key = 'access'",
    ).run();
  });

  it('says nothing about who reported', async () => {
    const at = Date.now() - 60_000;
    const { id } = await send(ANN, { note: ' Icy on the left ', at });
    const response = await call('GET', '/reports');
    const text = await response.text();
    expect((JSON.parse(text) as ReportFeed).reports).toEqual([
      {
        id,
        obstacleId: 'place:big-rock',
        condition: 'hard',
        note: 'Icy on the left',
        photo: false,
        at,
        confirmations: 0,
        confirmedAt: null,
        flagged: false,
      },
    ]);
    expect(text).not.toMatch(/author|[0-9a-f]{64}/);
  });

  it('answers a phone that is up to date with nothing', async () => {
    await send(ANN);
    const { version } = await feed();
    const again = () => call('GET', `/reports?version=${version}`);
    expect((await again()).status).toBe(204);
    await send(BEN);
    expect((await again()).status).toBe(200);
  });

  it('gives the ten newest for each obstacle', async () => {
    const now = Date.now();
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        send(i % 2 ? ANN : BEN, { at: now - i * 60_000, note: String(i) }),
      ),
    );
    await send(CAT, { obstacle: { placeId: 'old-bridge' }, at: now - DAY_MS });
    const { reports } = await feed();
    expect(reports.map(({ note }) => note)).toEqual([
      ...Array.from({ length: 10 }, (_, i) => String(i)),
      '',
    ]);
  });
});

describe('sending a report', () => {
  it('posts once however often it is sent, and only changes the note', async () => {
    const at = Date.now() - 5_000;
    const { id } = await send(ANN, { at });
    await send(ANN, { at }, id);
    await send(ANN, { at: at + 1, condition: 'easy', note: 'Later' }, id);
    const { reports } = await feed();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ at, condition: 'hard', note: 'Later' });
  });

  it('never takes a time in the future', async () => {
    const { id } = await send(ANN, { at: Date.now() + DAY_MS });
    expect((await find(id))!.at).toBeLessThanOrEqual(Date.now());
  });

  it('rejects bad input', async () => {
    const statuses = await Promise.all(
      [
        send(ANN, { condition: 'safe' }),
        send(ANN, { note: 'x'.repeat(301) }),
        send(ANN, { obstacle: { placeId: 'Big Rock' } }),
        send(ANN, { obstacle: { id: newId(), lat: 144, lon: 0 } }),
        send(ANN, { at: -1 }),
        send('short'),
        send(ANN, {}, 'not-an-id'),
      ].map(async (sent) => (await sent).status),
    );
    expect(statuses).toEqual([400, 400, 400, 400, 400, 400, 404]);
  });

  it('limits how many one device sends in an hour', async () => {
    const ids = await Array.from({ length: 20 }).reduce<Promise<string[]>>(
      async (sent) => [...(await sent), (await send(ANN)).id],
      Promise.resolve([]),
    );
    expect((await send(ANN)).status).toBe(429);
    expect((await send(BEN)).status).toBe(200);
    // Adding a note to one already sent still works.
    expect((await send(ANN, { note: 'More' }, ids[0])).status).toBe(200);
    limit.mockResolvedValue({ success: false });
    expect((await send(BEN)).status).toBe(429);
  });
});

describe('added obstacles', () => {
  const near = { lat: SPOT.lat + 10 / 111_195, lon: SPOT.lon };
  const far = { lat: SPOT.lat + 60 / 111_195, lon: SPOT.lon };

  it('joins one that is already there', async () => {
    const obstacle = { id: newId(), name: 'Mud hole', ...SPOT };
    await send(ANN, { obstacle });
    const joined = await send(BEN, {
      obstacle: { id: newId(), name: 'Bog', ...near },
    });
    expect(await joined.response.json<SavedReport>()).toEqual({
      obstacleId: obstacle.id,
    });
    await send(CAT, { obstacle: { id: newId(), ...far } });
    const { obstacles } = await feed();
    expect(obstacles.map(({ name }) => name).sort()).toEqual(['', 'Mud hole']);
  });

  it('can be named later, by anyone until it has a name', async () => {
    const obstacle = { id: newId(), ...SPOT };
    const { id } = await send(ANN, { obstacle });

    const name = async (as: string, value: string, report?: string) => {
      await send(as, { obstacle: { ...obstacle, name: value } }, report);

      return (await feed()).obstacles[0]!.name;
    };

    expect(await name(ANN, 'Mud hole', id)).toBe('Mud hole');
    expect(await name(BEN, 'Bog')).toBe('Mud hole');
    expect(await name(ANN, '', id)).toBe('Mud hole');
    expect(await name(ANN, 'Mud pit', id)).toBe('Mud pit');
  });

  it('goes with its last report, and its name with whoever gave it', async () => {
    const obstacle = { id: newId(), name: 'Mud hole', ...SPOT };
    const [first, second] = [
      await send(ANN, { obstacle }),
      await send(BEN, { obstacle }),
    ];
    await act(ANN, 'DELETE', first.id);
    expect((await feed()).obstacles).toEqual([
      { id: obstacle.id, name: '', ...SPOT },
    ]);
    await act(BEN, 'DELETE', second.id);
    expect((await feed()).obstacles).toEqual([]);
  });
});

describe('confirming, flagging and removing', () => {
  it('counts each person once and keeps their latest time', async () => {
    const at = Date.now() - 60_000;
    const { id } = await send(ANN, { at });
    const confirm = (as: string, when: number) =>
      act(as, 'PUT', `${id}/confirmation`, { at: when });
    await confirm(BEN, at + 30_000);
    await confirm(BEN, at + 10_000);
    // Before the report itself, so it cannot be about it.
    await confirm(CAT, at - 30_000);
    expect(await find(id)).toMatchObject({
      confirmations: 2,
      confirmedAt: at + 30_000,
    });
    expect((await confirm(ANN, at)).status).toBe(409);
    expect(
      (await act(BEN, 'PUT', `${newId()}/confirmation`, { at })).status,
    ).toBe(404);
  });

  it('lets only its author change or delete a report', async () => {
    const { id } = await send(ANN);
    expect((await send(BEN, { note: 'Mine' }, id)).status).toBe(403);
    expect((await act(BEN, 'DELETE', id)).status).toBe(403);
    expect((await addPhoto(BEN, id)).status).toBe(403);
    expect((await act(ANN, 'DELETE', id)).status).toBe(204);
    expect(await find(id)).toBeUndefined();
    expect((await act(ANN, 'DELETE', id)).status).toBe(404);
  });

  // They may be deleting their account, after the event code changed.
  it('lets authors delete with a session alone, but not without one', async () => {
    const { id } = await send(ANN);
    const remove = (options: Options) =>
      call('DELETE', `/reports/${id}`, { event: 'old-code', ...options });
    expect((await remove({ as: ANN, session: '' })).status).toBe(403);
    expect((await remove({ as: BEN })).status).toBe(403);
    expect(await find(id)).toBeDefined();
    expect((await remove({ as: ANN })).status).toBe(204);
    expect(await find(id)).toBeUndefined();
  });

  it('hides words and photo after two flags, but never the condition', async () => {
    const obstacle = { id: newId(), name: 'Rude name', ...SPOT };
    const { id } = await send(ANN, {
      obstacle,
      condition: 'blocked',
      note: 'Rude',
    });
    await addPhoto(ANN, id);
    await act(BEN, 'PUT', `${id}/flag`);
    await act(BEN, 'PUT', `${id}/flag`);
    expect(await find(id)).toMatchObject({ note: 'Rude', flagged: false });

    await act(CAT, 'PUT', `${id}/flag`);
    expect(await find(id)).toMatchObject({
      condition: 'blocked',
      note: '',
      photo: false,
      flagged: true,
    });
    expect((await feed()).obstacles[0]!.name).toBe('');
    expect((await call('GET', `/reports/${id}/photo`)).status).toBe(404);

    const listed = await (await organize('GET', '')).json<FlaggedReport[]>();
    expect(listed).toMatchObject([
      { id, note: 'Rude', photo: true, obstacleName: 'Rude name', flags: 2 },
    ]);
    expect((await organize('GET', `/${id}/photo`)).status).toBe(200);
  });

  it('shows a report again once an organizer keeps it, until it changes', async () => {
    const { id } = await send(ANN, { note: 'Fine' });
    const flag = () =>
      Promise.all([BEN, CAT].map((as) => act(as, 'PUT', `${id}/flag`)));
    await flag();
    expect((await organize('POST', `/${id}/keep`)).status).toBe(204);
    await flag();
    expect(await find(id)).toMatchObject({ note: 'Fine', flagged: false });
    await send(ANN, { note: 'Rude' }, id);
    expect(await find(id)).toMatchObject({ note: '', flagged: true });
  });

  it('lets organizers remove any report, and nobody else', async () => {
    const { id } = await send(ANN);
    await addPhoto(ANN, id);
    const guess = (method: string, path: string) =>
      call(method, `/organizer/reports${path}`, { key: 'guess' });
    expect((await guess('DELETE', `/${id}`)).status).toBe(401);
    expect((await guess('GET', '')).status).toBe(401);
    expect((await organize('DELETE', `/${id}`)).status).toBe(204);
    expect(await find(id)).toBeUndefined();
    expect(await env.PHOTOS.head(photoKey(id))).toBeNull();
  });
});

describe('blocking', () => {
  const block = (as: string, id: string) => act(as, 'PUT', `${id}/block`);
  const blockedFor = async (as?: string) =>
    (await (await call('GET', '/reports', as ? { as } : {})).json<ReportFeed>())
      .blocked;
  const blocks = async () =>
    env.DB.prepare('SELECT COUNT(*) AS n FROM report_blocks').first<number>(
      'n',
    );

  it('lists what the blocked author wrote, only to whoever blocked them', async () => {
    const [first, second] = [await send(ANN), await send(ANN)];
    await send(CAT);
    const { version } = await feed();
    expect((await block(BEN, first.id)).status).toBe(204);
    expect((await block(BEN, first.id)).status).toBe(204);
    // Phones that were up to date hear about it.
    expect((await call('GET', `/reports?version=${version}`)).status).toBe(200);
    expect((await blockedFor(BEN))?.sort()).toEqual(
      [first.id, second.id].sort(),
    );
    expect(await blockedFor(CAT)).toEqual([]);
    expect(await blockedFor()).toBeUndefined();
    const later = await send(ANN);
    expect(await blockedFor(BEN)).toContain(later.id);
    const text = await (await call('GET', '/reports', { as: BEN })).text();
    expect(text).not.toMatch(/author|[0-9a-f]{64}/);
  });

  it('flags the report too', async () => {
    const { id } = await send(ANN, { note: 'Rude' });
    await block(BEN, id);
    expect(await find(id)).toMatchObject({ flagged: false });
    await block(CAT, id);
    expect(await find(id)).toMatchObject({ note: '', flagged: true });
  });

  it('needs someone else’s report', async () => {
    const { id } = await send(ANN);
    expect((await block(ANN, id)).status).toBe(409);
    expect((await block(BEN, newId())).status).toBe(404);
    expect((await call('PUT', `/reports/${id}/block`)).status).toBe(400);
    expect(await blocks()).toBe(0);
  });

  it('forgets a block once its author has no reports left', async () => {
    const { id } = await send(ANN);
    await block(BEN, id);
    await purge(env);
    expect(await blocks()).toBe(1);
    await act(ANN, 'DELETE', id);
    await purge(env);
    expect(await blocks()).toBe(0);
  });
});

describe('language', () => {
  it('is refused in notes and obstacle names', async () => {
    const refused = [
      await send(ANN, { note: 'This is shit' }),
      await send(ANN, {
        obstacle: { id: newId(), name: 'Fuck hill', ...SPOT },
      }),
    ];
    expect(refused.map(({ status }) => status)).toEqual([400, 400]);
    expect(await refused[0]!.response.json()).toEqual({
      error: LANGUAGE_REFUSAL,
    });
    expect((await feed()).reports).toEqual([]);
    expect(
      (await send(ANN, { note: 'Spicy climb, retarded timing' })).status,
    ).toBe(200);
  });
});

describe('photos', () => {
  it('removes everything but the picture', async () => {
    const { id } = await send(ANN);
    const secret = new TextEncoder().encode('Exif 44.61 -69.465');
    const [app1, comment] = [segment(0xe1, secret), segment(0xfe, secret)];
    const bytes = new Uint8Array([
      ...jpeg({ extra: [...app1, ...comment] }),
      ...secret,
    ]);
    expect((await addPhoto(ANN, id, { bytes })).status).toBe(204);
    expect((await find(id))!.photo).toBe(true);
    const response = await call('GET', `/reports/${id}/photo`);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    const stored = new Uint8Array(await response.arrayBuffer());
    expect(stored).toEqual(jpeg());
    expect(new TextDecoder().decode(stored)).not.toContain('Exif');
  });

  it('refuses anything that is not a small JPEG', async () => {
    const { id } = await send(ANN);
    const status = async (bytes: Uint8Array<ArrayBuffer>) =>
      (await addPhoto(ANN, id, { bytes })).status;
    expect(await status(new TextEncoder().encode('<svg/>'))).toBe(400);
    expect(await status(jpeg().slice(0, -4))).toBe(400);
    expect(await status(jpeg({ width: 4000 }))).toBe(400);
    expect(await status(jpeg({ data: PHOTO_MAX_BYTES }))).toBe(400);
    expect((await find(id))!.photo).toBe(false);
  });

  it('stops before storage could cost anything', async () => {
    const { id } = await send(ANN);
    const full = await send(BEN);
    await env.DB.prepare('UPDATE reports SET photo_bytes = 1e9 WHERE id = ?')
      .bind(full.id)
      .run();
    expect((await addPhoto(ANN, id)).status).toBe(409);
  });

  it('works without a bucket, except for photos', async () => {
    const { PHOTOS: _, ...rest } = env;
    const without = { ...rest, PHOTOS: undefined } as unknown as Partial<Env>;
    const { id } = await send(ANN);
    const response = await call('GET', '/reports', { env: without });
    expect(await response.json<ReportFeed>()).toMatchObject({
      photos: false,
      reports: [{ id }],
    });
    expect((await addPhoto(ANN, id, { env: without })).status).toBe(503);
    expect(
      (await call('DELETE', `/reports/${id}`, { as: ANN, env: without }))
        .status,
    ).toBe(204);
    await expect(purgePhotos(undefined)).resolves.toBeUndefined();
  });

  it('are deleted with their reports two weeks later', async () => {
    const { id } = await send(ANN, { obstacle: { id: newId(), ...SPOT } });
    await addPhoto(ANN, id);
    const cleanUp = (now: number) =>
      Promise.all([purge(env, now), purgePhotos(env.PHOTOS, now)]);
    await cleanUp(Date.now() + 13 * DAY_MS);
    expect(await find(id)).toMatchObject({ photo: true });
    await cleanUp(Date.now() + 15 * DAY_MS);
    expect(await feed()).toMatchObject({ reports: [], obstacles: [] });
    expect(await env.PHOTOS.head(photoKey(id))).toBeNull();
  });
});

describe('reading a JPEG', () => {
  it('keeps every scan, with escaped bytes and restart markers in it', () => {
    const scan = [0x01, 0xff, 0x00, 0x02, 0xff, 0xd3, 0x03];
    const twoScans = jpeg({ scans: [scan, scan] });
    expect(cleanJpeg(twoScans)).toEqual({
      bytes: twoScans,
      width: 640,
      height: 480,
    });
  });

  it('gives up on one that is cut off', () => {
    const whole = jpeg();
    Array.from({ length: whole.length }, (_, end) => end).forEach((end) => {
      expect(cleanJpeg(whole.slice(0, end))).toBeNull();
    });
  });
});
