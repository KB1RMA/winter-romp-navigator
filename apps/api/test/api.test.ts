import type {
  Announcement,
  GroupState,
  Membership,
  OrganizerStats,
  PublishedGroup,
} from '@romp/shared';
import {
  applyD1Migrations,
  type D1Migration,
  runDurableObjectAlarm,
  runInDurableObject,
} from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const ON_TRAILS = { lat: 44.61, lon: -69.465 };
const OFF_TRAILS = { lat: 44.65, lon: -69.5 };

const call = (
  method: string,
  path: string,
  options: { body?: unknown; token?: string; event?: string } = {},
) =>
  exports.default.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'X-Event-Code': options.event ?? 'test-event',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? null : JSON.stringify(options.body),
    }),
  );

const createGroup = async (name = 'Series Trucks') =>
  (
    await call('POST', '/groups', {
      body: {
        group: { name, tag: 'slow' },
        member: { name: 'Chris', truck: '88' },
      },
    })
  ).json<Membership>();

const join = async (code: string, name = 'Pat') =>
  (
    await call('POST', `/groups/${code}/members`, { body: { name } })
  ).json<Membership>();

const report = (
  { group, token }: Membership,
  where: { lat: number; lon: number },
  at = Date.now(),
) =>
  call('PUT', `/groups/${group.code}/position`, {
    token,
    body: { ...where, at },
  });

const state = async ({ group, token }: Membership) =>
  (await call('GET', `/groups/${group.code}`, { token })).json<GroupState>();

const published = async () =>
  (await call('GET', '/event/groups')).json<PublishedGroup[]>();
const stats = async () =>
  (
    await call('GET', '/organizer/stats', { token: 'test-organizer' })
  ).json<OrganizerStats>();

beforeAll(() =>
  applyD1Migrations(
    env.DB,
    (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS,
  ),
);
afterEach(() => vi.restoreAllMocks());

describe('access', () => {
  it('needs the event code', async () => {
    expect((await call('GET', '/event/groups', { event: 'nope' })).status).toBe(
      401,
    );
    expect((await call('POST', '/groups', { event: '' })).status).toBe(401);
  });

  it('keeps outsiders and other groups out of a group', async () => {
    const [ours, theirs] = [await createGroup(), await createGroup()];
    expect((await call('GET', `/groups/${ours.group.code}`)).status).toBe(401);
    expect(
      (await call('GET', `/groups/${ours.group.code}`, { token: theirs.token }))
        .status,
    ).toBe(401);
  });

  it('rejects unknown codes and bad input', async () => {
    expect(
      (await call('POST', '/groups/ZZZZZZ/members', { body: { name: 'Pat' } }))
        .status,
    ).toBe(404);
    const group = await createGroup();
    expect((await report(group, { lat: 144, lon: 0 })).status).toBe(400);
  });
});

describe('groups', () => {
  it('shares positions with the group', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code.toLowerCase());
    expect((await report(friend, ON_TRAILS)).status).toBe(204);
    const { members } = await state(leader);
    expect(members.map(({ name, leader }) => [name, leader])).toEqual([
      ['Chris', true],
      ['Pat', false],
    ]);
    expect(members[1]!.position).toMatchObject({ ...ON_TRAILS, source: 'app' });
  });

  it('ignores positions older than the current one and clamps future clocks', async () => {
    const group = await createGroup();
    const now = Date.now();
    await report(group, ON_TRAILS, now);
    await report(group, OFF_TRAILS, now - 60_000);
    expect((await state(group)).members[0]!.position).toMatchObject(ON_TRAILS);
    const other = await createGroup();
    await report(other, ON_TRAILS, now + 3_600_000);
    expect((await state(other)).members[0]!.position!.at).toBeLessThanOrEqual(
      Date.now(),
    );
  });

  it('removes a position as soon as someone stops sharing', async () => {
    const group = await createGroup();
    await report(group, ON_TRAILS);
    await call('DELETE', `/groups/${group.group.code}/position`, {
      token: group.token,
    });
    expect((await state(group)).members[0]!.position).toBeNull();
  });

  it('passes leadership on, then deletes the group with its last member', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code);
    const leave = ({ group, token }: Membership) =>
      call('DELETE', `/groups/${group.code}/members/me`, { token });
    await leave(leader);
    expect((await state(friend)).members).toMatchObject([
      { name: 'Pat', leader: true },
    ]);
    await leave(friend);
    expect(
      (
        await call('POST', `/groups/${leader.group.code}/members`, {
          body: { name: 'Sam' },
        })
      ).status,
    ).toBe(404);
  });

  it('deletes everything once the event is over', async () => {
    const group = await createGroup();
    await report(group, ON_TRAILS);
    const room = env.GROUP_ROOM.getByName(group.group.code);
    await runInDurableObject(room, (_, ctx) => {
      ctx.storage.sql.exec(
        "UPDATE settings SET value = json_set(value, '$.expiresAt', 1)",
      );
    });
    await runDurableObjectAlarm(room);
    expect(await room.state()).toBeNull();
  });

  it('streams changes over a WebSocket', async () => {
    const leader = await createGroup();
    const connect = (token: string) =>
      exports.default.fetch(
        new Request(`https://api.test/v1/groups/${leader.group.code}/live`, {
          headers: {
            Upgrade: 'websocket',
            'Sec-WebSocket-Protocol': `romp, ${token}`,
          },
        }),
      );
    // Strangers get told to go away, and nothing about the group.
    const refused = (await connect('wrong')).webSocket!;
    const leaked = vi.fn();
    refused.addEventListener('message', leaked);
    const closed = new Promise<number>((resolve) => {
      refused.addEventListener('close', ({ code }) => {
        resolve(code);
      });
    });
    refused.accept();
    expect(await closed).toBe(4001);
    expect(leaked).not.toHaveBeenCalled();
    const socket = (await connect(leader.token)).webSocket!;
    const messages: GroupState[] = [];
    socket.addEventListener('message', ({ data }) =>
      messages.push(JSON.parse(data as string) as GroupState),
    );
    socket.accept();
    await report(leader, ON_TRAILS);
    await vi.waitFor(() => {
      expect(messages.at(-1)?.members[0]!.position).toMatchObject(ON_TRAILS);
    });
    socket.close();
  });
});

describe('event-wide view', () => {
  it('shows a group to everyone only after its leader publishes it', async () => {
    const leader = await createGroup('Published');
    const friend = await join(leader.group.code);
    await report(leader, { lat: 44.61, lon: -69.464 });
    await report(friend, { lat: 44.612, lon: -69.466 });
    const mine = async () =>
      (await published()).filter(({ name }) => name === 'Published');
    expect(await mine()).toEqual([]);

    const publish = (token: string, value: boolean) =>
      call('PATCH', `/groups/${leader.group.code}`, {
        token,
        body: { published: value },
      });
    expect((await publish(friend.token, true)).status).toBe(403);
    await publish(leader.token, true);

    const [group] = await mine();
    expect(group).toMatchObject({ tag: 'slow', trucks: 2 });
    expect(group!.lat).toBeCloseTo(44.611);
    expect(JSON.stringify(group)).not.toMatch(
      new RegExp(`Chris|Pat|${leader.group.code}`),
    );

    await publish(leader.token, false);
    expect(await mine()).toEqual([]);
  });

  it('counts fresh trucks on the trails for organizers, published or not', async () => {
    const before = await stats();
    const leader = await createGroup();
    const [offTrails, silent] = [
      await join(leader.group.code),
      await join(leader.group.code),
    ];
    await report(leader, ON_TRAILS);
    await report(offTrails, OFF_TRAILS);
    await report(silent, ON_TRAILS, Date.now() - 20 * 60_000);
    const after = await stats();
    expect(after.trucksOnTrails - before.trucksOnTrails).toBe(1);
    expect(after.trucksSharing - before.trucksSharing).toBe(2);
    expect(
      (await call('GET', '/organizer/stats', { token: 'guess' })).status,
    ).toBe(401);
  });
});

describe('announcements', () => {
  it('saves and lists announcements from organizers only', async () => {
    const body = { title: 'Lunch is on', body: 'Habitat shed' };
    expect(
      (await call('POST', '/organizer/announcements', { token: 'guess', body }))
        .status,
    ).toBe(401);
    expect(
      (
        await call('POST', '/organizer/announcements', {
          token: 'test-organizer',
          body,
        })
      ).status,
    ).toBe(201);
    expect(
      (await (await call('GET', '/announcements')).json<Announcement[]>())[0],
    ).toMatchObject(body);
  });
});
