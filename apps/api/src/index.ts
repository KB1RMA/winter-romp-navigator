import {
  type Announcement,
  AskToJoin,
  CODE_PATTERN,
  CreateGroup,
  JoinGroup,
  MemberUpdate,
  GroupUpdate,
  NearbyFix,
  NewAnnouncement,
  Position,
  PushDevice,
  StartSimulation,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { HTTPException } from 'hono/http-exception';
import { accounts, purge } from './accounts';
import { bearer, caller, fail, parseBody } from './accounts/http';
import type { User } from './accounts/sessions';
import { wellKnown } from './accounts/passkeys';
import { signIn } from './accounts/sign-in';
import { accountPages } from './accounts/web';
import { attendee, organizer, reporter, requireAllowedText } from './guards';
import { map } from './map';
import { pages } from './pages';
import { deliver, type PushJob, queueAnnouncement, saveDevice } from './push';
import { reports } from './reports';
import { purgePhotos } from './reports/photos';
import { randomCode } from './security';
import { allowsSimulation } from './simulation';

export { EventHub } from './event-hub';
export { GroupRoom } from './group-room';

type App = {
  Bindings: Env;
  Variables: {
    memberId: string;
    author: string;
    user: User;
    session: string;
  };
};

const room = (c: Context<App>) => {
  const code = c.req.param('code')?.toUpperCase() ?? '';
  if (!CODE_PATTERN.test(code)) throw fail(404, 'Group not found');

  return c.env.GROUP_ROOM.getByName(code);
};

/** For people outside a group, who know its public id but not its code. */
const nearbyRoom = async (c: Context<App>) => {
  const roomId = await hub(c).roomOf(c.req.param('id') ?? '');
  if (!roomId) throw fail(404, 'Group not found');

  return c.env.GROUP_ROOM.get(c.env.GROUP_ROOM.idFromString(roomId));
};

const hub = (c: Context<App>) => c.env.EVENT_HUB.getByName('event');

/** Goes after `organizer`: even they cannot simulate anything at the real event. */
const simulator = defineMiddleware<App>(async (c, next) => {
  if (!allowsSimulation(c.env))
    throw fail(403, 'This server does not allow simulations');
  await next();
});

/** Slows down looking for groups from many made-up places, and flooding them with requests. */
const nearbyLimit = defineMiddleware<App>(async (c, next) => {
  const { success } = await c.env.GUESS_LIMIT.limit({
    key: `nearby:${caller(c)}`,
  });
  if (!success) throw fail(429, 'Too many attempts, wait a minute');
  await next();
});

const member = defineMiddleware<App>(async (c, next) => {
  const memberId = await room(c).authenticate(bearer(c));
  if (!memberId) throw fail(401, 'Not a member of this group');
  c.set('memberId', memberId);
  await next();
});

export const root = new Hono<App>();
// For people: an account without the app, and the old addresses of the public pages.
root.route('/', pages);
root.route('/', accountPages);
root.route('/', wellKnown);
const app = root.basePath('/v1');

root.onError((error, c) => {
  if (error instanceof HTTPException)
    return c.json({ error: error.message, reason: error.cause }, error.status);
  console.error(error);

  return c.json({ error: 'Something went wrong' }, 500);
});
root.notFound((c) => c.json({ error: 'Not found' }, 404));

app.get('/health', (c) => c.json({ ok: true }));

// Event-wide, for attendees
app.get('/event/groups', attendee, async (c) =>
  c.json([
    ...(await hub(c).publishedGroups()),
    ...(allowsSimulation(c.env) ? await hub(c).simulatedGroups() : []),
  ]),
);

app.post('/event/groups/:id/flag', attendee, reporter, async (c) => {
  if (!(await hub(c).flag(c.req.param('id'), c.var.author)))
    throw fail(404, 'Group not found');

  return c.body(null, 204);
});

app.get('/announcements', attendee, async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, title, body, created_at AS createdAt FROM announcements ORDER BY id DESC LIMIT 50',
  ).all<Announcement>();

  return c.json(results);
});

app.post('/devices', attendee, async (c) => {
  await saveDevice(c.env.DB, await parseBody(c, PushDevice), c.var.session);

  return c.body(null, 204);
});

// Groups
app.post('/groups', attendee, async (c) => {
  const { group, member } = await parseBody(c, CreateGroup);
  requireAllowedText(group.name, group.tag, member.name, member.truck);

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
  const details = await parseBody(c, JoinGroup);
  requireAllowedText(details.name, details.truck);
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

/** Apart from the group itself, so that simulated members never mix with real ones. */
app.get('/groups/:code/simulated-members', member, async (c) => {
  const group = allowsSimulation(c.env) ? await room(c).state() : null;

  return c.json(group ? await hub(c).simulatedMembers(group.id) : []);
});

app.patch('/groups/:code', member, async (c) => {
  const changes = await parseBody(c, GroupUpdate);
  requireAllowedText(changes.name, changes.tag);
  const state = await room(c).update(c.var.memberId, changes);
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

app.patch('/groups/:code/members/me', member, async (c) => {
  const { truck } = await parseBody(c, MemberUpdate);
  requireAllowedText(truck);

  return c.json(await room(c).setTruck(c.var.memberId, truck));
});

app.delete('/groups/:code/members/me', member, async (c) => {
  await room(c).leave(c.var.memberId);

  return c.body(null, 204);
});

// After `me`, which still means leaving.
app.delete('/groups/:code/members/:memberId', member, async (c) => {
  const result = await room(c).remove(c.var.memberId, c.req.param('memberId'));
  if (result === 'forbidden')
    throw fail(403, 'Only the group leader can remove someone');
  if (result === 'gone') throw fail(404, 'They are not in this group');

  return c.body(null, 204);
});

// Joining nearby: a member opens a window, someone close by asks, and any member admits them.
app.put('/groups/:code/nearby', member, async (c) =>
  c.json(
    await room(c).openNearby(c.var.memberId, await parseBody(c, NearbyFix)),
  ),
);

app.delete('/groups/:code/nearby', member, async (c) => {
  await room(c).closeNearby();

  return c.body(null, 204);
});

app.post('/groups/:code/requests/:requestId/admit', member, async (c) => {
  const result = await room(c).admit(c.req.param('requestId'));
  if (result === 'gone') throw fail(404, 'They are no longer waiting');
  if (result === 'full') throw fail(409, 'This group is full');

  return c.body(null, 204);
});

app.delete('/groups/:code/requests/:requestId', member, async (c) => {
  await room(c).decline(c.req.param('requestId'));

  return c.body(null, 204);
});

// A POST, so that positions stay out of URLs and logs.
app.post('/nearby', attendee, nearbyLimit, async (c) =>
  c.json(await hub(c).nearbyGroups(await parseBody(c, NearbyFix))),
);

app.post('/nearby/:id/requests', attendee, nearbyLimit, async (c) => {
  const { member: details, position } = await parseBody(c, AskToJoin);
  requireAllowedText(details.name, details.truck);
  const ticket = await (await nearbyRoom(c)).ask(details, position);
  // Being too far away looks the same, so this gives away nothing about where they are.
  if (ticket === 'closed') throw fail(404, 'Group not found');
  if (ticket === 'busy')
    throw fail(409, 'This group cannot take more requests right now');

  return c.json(ticket, 201);
});

app.get('/nearby/:id/requests/me', attendee, async (c) => {
  const status = await (await nearbyRoom(c)).joinStatus(bearer(c));
  if (!status) throw fail(404, 'Request not found or expired');

  return c.json(status);
});

app.delete('/nearby/:id/requests/me', attendee, async (c) => {
  await (await nearbyRoom(c)).cancelRequest(bearer(c));

  return c.body(null, 204);
});

app.get('/groups/:code/live', (c) => {
  if (c.req.header('Upgrade') !== 'websocket')
    throw fail(400, 'Expected a WebSocket');

  return room(c).fetch(c.req.raw);
});

// Organizers
app.get('/organizer/stats', organizer('moderate'), async (c) =>
  c.json(await hub(c).stats()),
);

app.get('/organizer/groups', organizer('moderate'), async (c) =>
  c.json(await hub(c).allGroups()),
);

app.get('/organizer/groups/flagged', organizer('moderate'), async (c) =>
  c.json(await hub(c).flaggedGroups()),
);

app.post('/organizer/groups/:id/keep', organizer('moderate'), async (c) => {
  if (!(await hub(c).keep(c.req.param('id'))))
    throw fail(404, 'Group not found');

  return c.body(null, 204);
});

app.delete('/organizer/groups/:id', organizer('moderate'), async (c) => {
  if (!(await hub(c).hide(c.req.param('id'))))
    throw fail(404, 'Group not found');

  return c.body(null, 204);
});

app.get('/organizer/simulation', organizer('simulate'), simulator, async (c) =>
  c.json(await hub(c).simulationStatus()),
);

app.put(
  '/organizer/simulation',
  organizer('simulate'),
  simulator,
  async (c) => {
    const { groups, minutes, routes, groupCode } = await parseBody(
      c,
      StartSimulation,
    );
    const group = groupCode
      ? await c.env.GROUP_ROOM.getByName(groupCode).state()
      : null;
    if (groupCode && !group) throw fail(404, 'Group not found');
    const startedAt = Date.now();

    return c.json(
      await hub(c).startSimulation({
        groups,
        routes,
        groupId: group?.id ?? null,
        startedAt,
        endsAt: startedAt + minutes * 60_000,
      }),
      201,
    );
  },
);

app.delete(
  '/organizer/simulation',
  organizer('simulate'),
  simulator,
  async (c) => {
    await hub(c).stopSimulation();

    return c.body(null, 204);
  },
);

app.get('/organizer/announcements', organizer('announce'), async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, title, body, created_at AS createdAt FROM announcements ORDER BY id DESC',
  ).all<Announcement>();

  return c.json(results);
});

// Changing or deleting one cannot recall a notification that already went out.
app.put('/organizer/announcements/:id', organizer('announce'), async (c) => {
  const { title, body } = await parseBody(c, NewAnnouncement);
  const announcement = await c.env.DB.prepare(
    'UPDATE announcements SET title = ?, body = ? WHERE id = ? RETURNING id, title, body, created_at AS createdAt',
  )
    .bind(title, body, Number(c.req.param('id')))
    .first<Announcement>();
  if (!announcement) throw fail(404, 'Announcement not found');

  return c.json(announcement);
});

app.delete('/organizer/announcements/:id', organizer('announce'), async (c) => {
  const { meta } = await c.env.DB.prepare(
    'DELETE FROM announcements WHERE id = ?',
  )
    .bind(Number(c.req.param('id')))
    .run();
  if (!meta.changes) throw fail(404, 'Announcement not found');

  return c.body(null, 204);
});

app.post('/organizer/announcements', organizer('announce'), async (c) => {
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

app.route('/', signIn);
app.route('/', accounts);
app.route('/', reports);
app.route('/', map);

export default {
  fetch: root.fetch,
  // Batches hold one job each: see max_batch_size in wrangler.jsonc.
  queue: async ({ messages }, env) => {
    await Promise.all(messages.map(({ body }) => deliver(env, body)));
  },
  scheduled: async (_event, env) => {
    await Promise.all([purge(env), purgePhotos(env.PHOTOS)]);
  },
} satisfies ExportedHandler<Env, PushJob>;
