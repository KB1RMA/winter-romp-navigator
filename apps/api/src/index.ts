import {
  type Announcement,
  CreateGroup,
  GroupUpdate,
  MemberDetails,
  NewAnnouncement,
  Position,
  PushDevice,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { HTTPException } from 'hono/http-exception';
import { deliver, type PushJob, queueAnnouncement, saveDevice } from './push';
import { CODE_PATTERN, randomCode, secretsMatch } from './security';

export { EventHub } from './event-hub';
export { GroupRoom } from './group-room';

type App = { Bindings: Env; Variables: { memberId: string } };

const fail = (status: 400 | 401 | 403 | 404 | 429 | 503, message: string) =>
  new HTTPException(status, { message });

const parseBody = async <T>(
  c: Context<App>,
  schema: {
    safeParse: (
      value: unknown,
    ) => { success: true; data: T } | { success: false };
  },
): Promise<T> => {
  const result = schema.safeParse(await c.req.json().catch(() => null));
  if (!result.success) throw fail(400, 'Invalid request');

  return result.data;
};

const bearer = (c: Context<App>) =>
  c.req.header('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';

const room = (c: Context<App>) => {
  const code = c.req.param('code')?.toUpperCase() ?? '';
  if (!CODE_PATTERN.test(code)) throw fail(404, 'Group not found');

  return c.env.GROUP_ROOM.getByName(code);
};

const hub = (c: Context<App>) => c.env.EVENT_HUB.getByName('event');

/** Checks a shared secret; only wrong guesses use up the caller's allowance. */
const requireSecret = async (
  c: Context<App>,
  given: string,
  expected: string,
  message: string,
) => {
  if (await secretsMatch(given, expected)) return;
  const { success } = await c.env.GUESS_LIMIT.limit({
    key: c.req.header('CF-Connecting-IP') ?? 'local',
  });
  throw success
    ? fail(401, message)
    : fail(429, 'Too many attempts, wait a minute');
};

/** Attendees prove they belong to the event with a code the organizers hand out. */
const attendee = defineMiddleware<App>(async (c, next) => {
  await requireSecret(
    c,
    c.req.header('X-Event-Code') ?? '',
    c.env.EVENT_CODE,
    'Wrong event code',
  );
  await next();
});

const organizer = defineMiddleware<App>(async (c, next) => {
  await requireSecret(c, bearer(c), c.env.ADMIN_TOKEN, 'Wrong organizer key');
  await next();
});

const member = defineMiddleware<App>(async (c, next) => {
  const memberId = await room(c).authenticate(bearer(c));
  if (!memberId) throw fail(401, 'Not a member of this group');
  c.set('memberId', memberId);
  await next();
});

const app = new Hono<App>().basePath('/v1');

app.onError((error, c) => {
  if (error instanceof HTTPException)
    return c.json({ error: error.message }, error.status);
  console.error(error);

  return c.json({ error: 'Something went wrong' }, 500);
});
app.notFound((c) => c.json({ error: 'Not found' }, 404));

app.get('/health', (c) => c.json({ ok: true }));

// Event-wide, for attendees
app.get('/event/groups', attendee, async (c) =>
  c.json(await hub(c).publishedGroups()),
);

app.get('/announcements', attendee, async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, title, body, created_at AS createdAt FROM announcements ORDER BY id DESC LIMIT 50',
  ).all<Announcement>();

  return c.json(results);
});

app.post('/devices', attendee, async (c) => {
  await saveDevice(c.env.DB, await parseBody(c, PushDevice));

  return c.body(null, 204);
});

// Groups
app.post('/groups', attendee, async (c) => {
  const { group, member } = await parseBody(c, CreateGroup);

  const attempt = async (triesLeft: number) => {
    const code = randomCode();
    const membership = await c.env.GROUP_ROOM.getByName(code).create(
      code,
      group,
      member,
    );
    if (membership) return membership;
    if (triesLeft === 0) throw fail(503, 'Could not create a group, try again');

    return attempt(triesLeft - 1);
  };

  return c.json(await attempt(3), 201);
});

app.post('/groups/:code/members', attendee, async (c) => {
  const details = await parseBody(c, MemberDetails);
  const membership = await room(c).join(details);
  if (membership) return c.json(membership, 201);
  const { success } = await c.env.GUESS_LIMIT.limit({
    key: c.req.header('CF-Connecting-IP') ?? 'local',
  });
  throw success
    ? fail(404, 'Group not found or full')
    : fail(429, 'Too many attempts, wait a minute');
});

app.get('/groups/:code', member, async (c) => c.json(await room(c).state()));

app.patch('/groups/:code', member, async (c) => {
  const state = await room(c).update(
    c.var.memberId,
    await parseBody(c, GroupUpdate),
  );
  if (!state) throw fail(403, 'Only the group leader can change this');

  return c.json(state);
});

app.put('/groups/:code/position', member, async (c) => {
  await room(c).updatePosition(c.var.memberId, await parseBody(c, Position));

  return c.body(null, 204);
});

app.delete('/groups/:code/position', member, async (c) => {
  await room(c).clearPosition(c.var.memberId);

  return c.body(null, 204);
});

app.delete('/groups/:code/members/me', member, async (c) => {
  await room(c).leave(c.var.memberId);

  return c.body(null, 204);
});

app.get('/groups/:code/live', (c) => {
  if (c.req.header('Upgrade') !== 'websocket')
    throw fail(400, 'Expected a WebSocket');

  return room(c).fetch(c.req.raw);
});

// Organizers
app.get('/organizer/stats', organizer, async (c) =>
  c.json(await hub(c).stats()),
);

app.post('/organizer/announcements', organizer, async (c) => {
  const { title, body } = await parseBody(c, NewAnnouncement);
  const announcement = await c.env.DB.prepare(
    'INSERT INTO announcements (title, body, created_at) VALUES (?, ?, ?) RETURNING id, title, body, created_at AS createdAt',
  )
    .bind(title, body, Date.now())
    .first<Announcement>();
  if (!announcement) throw new Error('Announcement was not saved');
  c.executionCtx.waitUntil(queueAnnouncement(c.env, announcement));

  return c.json(announcement, 201);
});

export default {
  fetch: app.fetch,
  // Batches hold one job each: see max_batch_size in wrangler.jsonc.
  queue: async ({ messages }, env) => {
    await Promise.all(messages.map(({ body }) => deliver(env, body)));
  },
} satisfies ExportedHandler<Env, PushJob>;
