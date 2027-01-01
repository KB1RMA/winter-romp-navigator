import type {
  Announcement,
  GroupState,
  LiveMessage,
  JoinStatus,
  JoinTicket,
  Membership,
  NearbyGroup,
  OrganizerStats,
  PublishedGroup,
} from '@romp/shared';
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { administratorSession, signedInDatabase } from './session';

const ON_TRAILS = { lat: 44.61, lon: -69.465 };
const OFF_TRAILS = { lat: 44.65, lon: -69.5 };

const call = (
  method: string,
  path: string,
  options: {
    body?: unknown;
    token?: string;
    session?: string;
    ip?: string;
  } = {},
) =>
  exports.default.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'X-Session': options.session ?? session,
        ...(options.ip ? { 'CF-Connecting-IP': options.ip } : {}),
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
  accuracy: number | null = 5,
) =>
  call('PUT', `/groups/${group.code}/position`, {
    token,
    body: { ...where, at, accuracy },
  });

const state = async ({ group, token }: Membership) =>
  (await call('GET', `/groups/${group.code}`, { token })).json<GroupState>();

const published = async () =>
  (await call('GET', '/event/groups')).json<PublishedGroup[]>();
const stats = async () =>
  (
    await call('GET', '/organizer/stats', { token: organizerToken })
  ).json<OrganizerStats>();

let session = '';
let organizerToken = '';
beforeAll(async () => {
  session = await signedInDatabase();
  organizerToken = await administratorSession();
});
afterEach(() => vi.restoreAllMocks());

describe('access', () => {
  it('needs a sign-in', async () => {
    expect((await call('GET', '/event/groups', { session: '' })).status).toBe(
      403,
    );
    expect((await call('POST', '/groups', { session: '' })).status).toBe(403);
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

  it('keeps the last position over one too far off, or of unknown error', async () => {
    const group = await createGroup();
    const now = Date.now();
    await report(group, ON_TRAILS, now - 3_000);
    expect((await report(group, OFF_TRAILS, now - 2_000, 251)).status).toBe(
      204,
    );
    expect((await report(group, OFF_TRAILS, now - 1_000, null)).status).toBe(
      204,
    );
    expect((await state(group)).members[0]!.position).toMatchObject({
      ...ON_TRAILS,
      at: now - 3_000,
    });
    await report(group, OFF_TRAILS, now, 150);
    expect((await state(group)).members[0]!.position).toMatchObject({
      ...OFF_TRAILS,
      accuracy: 150,
    });
  });

  it('never places a published group on its one good position', async () => {
    const leader = await createGroup('Rough and good');
    const friend = await join(leader.group.code);
    await call('PATCH', `/groups/${leader.group.code}`, {
      token: leader.token,
      body: { published: true },
    });
    await report(friend, OFF_TRAILS, Date.now(), 200);
    await report(leader, ON_TRAILS);
    const shown = (await published()).find(({ id }) => id === leader.group.id)!;
    expect(shown.trucks).toBe(2);
    expect(shown.lat).toBeCloseTo((ON_TRAILS.lat + OFF_TRAILS.lat) / 2);
    expect(shown.lon).toBeCloseTo((ON_TRAILS.lon + OFF_TRAILS.lon) / 2);
    expect(shown.approximate).toBe(true);
    // Yes or no: nothing says how far off, or because of whom.
    expect(Object.keys(shown).sort()).toEqual([
      'approximate',
      'at',
      'id',
      'lat',
      'lon',
      'name',
      'simulated',
      'tag',
      'trucks',
    ]);
    await report(friend, OFF_TRAILS, Date.now() + 1, 10);
    expect(
      (await published()).find(({ id }) => id === leader.group.id)?.approximate,
    ).toBe(false);
  });

  it('removes a position as soon as someone stops sharing', async () => {
    const group = await createGroup();
    await report(group, ON_TRAILS);
    await call('DELETE', `/groups/${group.group.code}/position`, {
      token: group.token,
    });
    expect((await state(group)).members[0]!.position).toBeNull();
  });

  it('lets members change their own vehicle only', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code);
    const change = (token: string) =>
      call('PATCH', `/groups/${leader.group.code}/members/me`, {
        token,
        body: { truck: '1995 Discovery, green' },
      });
    expect((await change('nobody')).status).toBe(401);
    expect((await change(friend.token)).status).toBe(200);
    expect((await state(leader)).members).toMatchObject([
      { name: 'Chris', truck: '88' },
      { name: 'Pat', truck: '1995 Discovery, green' },
    ]);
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

  it('tells members, and nobody else, which radio channel the group uses', async () => {
    const start = (radio: unknown) =>
      call('POST', '/groups', {
        body: {
          group: { name: 'On Air', radio },
          member: { name: 'Chris' },
        },
      });
    const response = await start({ service: 'gmrs', channel: 7 });
    const leader = await response.json<Membership>();
    const friend = await join(leader.group.code);
    expect((await state(friend)).radio).toEqual({
      service: 'gmrs',
      channel: 7,
    });

    const change = (token: string, body: unknown) =>
      call('PATCH', `/groups/${leader.group.code}`, { token, body });
    const ham = { service: 'ham', mhz: 146.52 };
    expect((await change(friend.token, { radio: ham })).status).toBe(403);
    await change(leader.token, { radio: ham });
    await change(leader.token, { published: true });
    await report(leader, ON_TRAILS);
    expect((await state(friend)).radio).toEqual(ham);
    const listed = (await published()).find(({ name }) => name === 'On Air');
    expect(listed).toBeDefined();
    expect(listed).not.toHaveProperty('radio');
    await change(leader.token, { radio: null });
    expect((await state(friend)).radio).toBeNull();

    const refused = [
      // The event's emergency channel.
      { service: 'gmrs', channel: 20 },
      { service: 'gmrs', channel: 23 },
      { service: 'gmrs', channel: 1.5 },
      { service: 'ham', mhz: 150 },
      { service: 'ham', mhz: 462.55 },
    ];
    const answers = await Promise.all(refused.map(start));
    expect(answers.map(({ status }) => status)).toEqual(refused.map(() => 400));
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
    const messages: LiveMessage[] = [];
    socket.addEventListener('message', ({ data }) =>
      messages.push(JSON.parse(data as string) as LiveMessage),
    );
    socket.accept();

    const next = async (count: number) => {
      await vi.waitFor(() => {
        expect(messages).toHaveLength(count);
      });

      return messages.at(-1);
    };

    // The whole group comes first.
    expect(await next(1)).toMatchObject({
      type: 'group',
      group: { members: [{ id: leader.memberId, position: null }] },
    });

    // A truck moving sends that truck alone.
    const at = Date.now();
    await report(leader, ON_TRAILS, at);
    expect(await next(2)).toEqual({
      type: 'position',
      memberId: leader.memberId,
      position: expect.objectContaining({ ...ON_TRAILS, at }) as unknown,
    });

    // An older fix changes nothing, so the next message is about the newcomer.
    await report(leader, ON_TRAILS, at - 1000);
    await join(leader.group.code);
    expect(await next(3)).toMatchObject({
      type: 'group',
      group: { members: [{ position: { at } }, { name: 'Pat' }] },
    });

    await call('DELETE', `/groups/${leader.group.code}/position`, {
      token: leader.token,
    });
    expect(await next(4)).toEqual({
      type: 'position',
      memberId: leader.memberId,
      position: null,
    });
    socket.close();
  });
});

describe('live updates', () => {
  const watch = async ({ group, token }: Membership) => {
    const socket = (
      await exports.default.fetch(
        new Request(`https://api.test/v1/groups/${group.code}/live`, {
          headers: {
            Upgrade: 'websocket',
            'Sec-WebSocket-Protocol': `romp, ${token}`,
          },
        }),
      )
    ).webSocket!;
    const messages: LiveMessage[] = [];
    socket.addEventListener('message', ({ data }) =>
      messages.push(JSON.parse(data as string) as LiveMessage),
    );
    socket.accept();

    return { socket, messages };
  };

  it('tells other members who moved, and catches up whoever reconnects', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code);
    const first = await watch(friend);
    await report(leader, ON_TRAILS);
    await vi.waitFor(() => {
      expect(first.messages.at(-1)).toMatchObject({
        type: 'position',
        memberId: leader.memberId,
        position: ON_TRAILS,
      });
    });
    first.socket.close();

    await report(leader, OFF_TRAILS, Date.now() + 1);
    const again = await watch(friend);
    await vi.waitFor(() => {
      expect(again.messages[0]).toMatchObject({
        type: 'group',
        group: { members: [{ position: OFF_TRAILS }, { position: null }] },
      });
    });
    again.socket.close();
  });

  it('sends the whole group when the clean-up clears an old position', async () => {
    const leader = await createGroup();
    await report(leader, ON_TRAILS, Date.now() - 13 * 3_600_000);
    const { socket, messages } = await watch(leader);
    await runDurableObjectAlarm(env.GROUP_ROOM.getByName(leader.group.code));
    await vi.waitFor(() => {
      expect(messages.at(-1)).toMatchObject({
        type: 'group',
        group: { members: [{ position: null }] },
      });
    });
    expect(messages).toHaveLength(2);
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

describe('joining nearby', () => {
  const HERE = { lat: 44.6124, lon: -69.4644, accuracy: 10 };
  const north = (meters: number) => ({
    ...HERE,
    lat: HERE.lat + meters / 111_195,
  });

  const open = ({ group, token }: Membership, where: object = HERE) =>
    call('PUT', `/groups/${group.code}/nearby`, { token, body: where });
  const close = ({ group, token }: Membership) =>
    call('DELETE', `/groups/${group.code}/nearby`, { token });
  const search = async (where: object = HERE) =>
    (await call('POST', '/nearby', { body: where })).json<NearbyGroup[]>();
  const finds = async ({ group }: Membership, where?: object) =>
    (await search(where)).some(({ id }) => id === group.id);
  const ask = ({ group }: Membership, name = 'Pat', position: object = HERE) =>
    call('POST', `/nearby/${group.id}/requests`, {
      body: { member: { name, truck: 'Ninety' }, position },
    });
  const ticketFor = async (membership: Membership, name?: string) =>
    (await ask(membership, name)).json<JoinTicket>();
  const poll = ({ group }: Membership, token: string) =>
    call('GET', `/nearby/${group.id}/requests/me`, { token });
  const status = async (membership: Membership, token: string) =>
    (await poll(membership, token)).json<JoinStatus>();
  const answer = (
    { group, token }: Membership,
    requestId: string,
    admit: boolean,
  ) =>
    admit
      ? call('POST', `/groups/${group.code}/requests/${requestId}/admit`, {
          token,
        })
      : call('DELETE', `/groups/${group.code}/requests/${requestId}`, {
          token,
        });

  const openGroup = async (name?: string) => {
    const leader = await createGroup(name);
    await open(leader);

    return leader;
  };

  const edit = ({ group }: Membership, sql: string) =>
    runInDurableObject(env.GROUP_ROOM.getByName(group.code), (_, ctx) => {
      ctx.storage.sql.exec(sql);
    });
  const stored = ({ group }: Membership) =>
    runInDurableObject(env.GROUP_ROOM.getByName(group.code), (_, ctx) =>
      JSON.stringify(
        ['settings', 'members', 'requests'].map((table) =>
          ctx.storage.sql.exec(`SELECT * FROM ${table}`).toArray(),
        ),
      ),
    );

  it('admits someone close by, whose token opens nothing before that', async () => {
    const leader = await openGroup();
    const friend = await join(leader.group.code, 'Sam');
    const { token } = await ticketFor(leader);
    expect(await status(leader, token)).toMatchObject({ status: 'pending' });
    expect(
      (await call('GET', `/groups/${leader.group.code}`, { token })).status,
    ).toBe(401);

    const [request] = (await state(leader)).requests;
    expect(request).toMatchObject({ name: 'Pat', truck: 'Ninety' });
    // Any member can admit, not only the leader.
    expect((await answer(friend, request!.id, true)).status).toBe(204);
    expect((await answer(leader, request!.id, true)).status).toBe(404);

    const admitted = await status(leader, token);
    if (admitted.status !== 'admitted') throw new Error(admitted.status);
    expect(admitted.membership.token).toBe(token);
    const group = await state(admitted.membership);
    expect(group.code).toBe(leader.group.code);
    expect(group.requests).toEqual([]);
    expect(group.members.map(({ name }) => name)).toEqual([
      'Chris',
      'Sam',
      'Pat',
    ]);
  });

  it('tells people nearby only the name, tag and an id', async () => {
    const leader = await openGroup('Close By');
    await report(leader, ON_TRAILS);
    expect(
      (await search()).filter(({ name }) => name === 'Close By'),
    ).toStrictEqual([{ id: leader.group.id, name: 'Close By', tag: 'slow' }]);

    const response = await ask(leader);
    const ticket = await response.json<JoinTicket>();
    expect(Object.keys(ticket).sort()).toEqual(['expiresAt', 'token']);
    expect(Object.keys(await status(leader, ticket.token)).sort()).toEqual([
      'expiresAt',
      'status',
    ]);
    // It stays out of the event-wide list too.
    expect((await published()).map(({ id }) => id)).not.toContain(
      leader.group.id,
    );
  });

  it('is off by default, and members choose when to open and close it', async () => {
    const leader = await createGroup();
    expect((await state(leader)).nearby).toBeNull();
    expect(await finds(leader)).toBe(false);
    expect((await ask(leader)).status).toBe(404);

    const before = Date.now();
    const { nearby } = await (await open(leader)).json<GroupState>();
    expect(Object.keys(nearby!)).toEqual(['closesAt']);
    expect(nearby!.closesAt - before).toBeLessThan(11 * 60_000);
    expect(await finds(leader)).toBe(true);

    const { token } = await ticketFor(leader);
    expect((await close(leader)).status).toBe(204);
    expect(await finds(leader)).toBe(false);
    expect((await ask(leader)).status).toBe(404);
    expect(await status(leader, token)).toEqual({ status: 'declined' });
    expect(await state(leader)).toMatchObject({ nearby: null, requests: [] });
  });

  it('closes itself and forgets where it was', async () => {
    const leader = await openGroup();
    await edit(
      leader,
      "UPDATE settings SET value = json_set(value, '$.nearby.closesAt', 1)",
    );
    expect((await state(leader)).nearby).toBeNull();
    expect((await ask(leader)).status).toBe(404);
    await runDurableObjectAlarm(env.GROUP_ROOM.getByName(leader.group.code));
    expect(await finds(leader)).toBe(false);
    expect(await stored(leader)).not.toContain('"lat');
  });

  it('wakes up in time to close', async () => {
    const leader = await openGroup();
    const { closesAt } = (await state(leader)).nearby!;
    const alarm = () =>
      runInDurableObject(
        env.GROUP_ROOM.getByName(leader.group.code),
        (_, ctx) => ctx.storage.getAlarm(),
      );
    expect(await alarm()).toBe(closesAt);
    const { expiresAt } = await ticketFor(leader);
    expect(await alarm()).toBe(Math.min(expiresAt, closesAt));
    await runDurableObjectAlarm(env.GROUP_ROOM.getByName(leader.group.code));
    expect(await alarm()).toBe(Math.min(expiresAt, closesAt));
  });

  it('closes when the member who opened it leaves', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code);
    await open(friend);
    await call('DELETE', `/groups/${leader.group.code}/members/me`, {
      token: friend.token,
    });
    expect((await state(leader)).nearby).toBeNull();
    expect(await finds(leader)).toBe(false);
  });

  it('is only for people close by', async () => {
    const leader = await openGroup();
    expect(await finds(leader, north(60))).toBe(true);
    expect(await finds(leader, north(400))).toBe(false);
    expect((await ask(leader, 'Pat', north(400))).status).toBe(404);
    expect((await state(leader)).requests).toEqual([]);
    // Claiming a rough fix doesn't widen the search.
    const rough = { ...north(400), accuracy: 5_000 };
    expect((await call('POST', '/nearby', { body: rough })).status).toBe(400);
    expect((await open(leader, rough)).status).toBe(400);
  });

  it("keeps only a rough spot for the member, and none of the asker's", async () => {
    const leader = await createGroup();
    await open(leader, { ...HERE, lat: 44.61237 });
    await ask(leader, 'Pat', { ...HERE, lat: 44.61281 });
    const everything = await stored(leader);
    expect(everything).toContain('44.612');
    expect(everything).not.toMatch(/44\.612\d/);
    expect(JSON.stringify(await state(leader))).not.toContain('44.61');
  });

  it('declines without letting anyone in', async () => {
    const leader = await openGroup();
    const { token } = await ticketFor(leader);
    const [request] = (await state(leader)).requests;
    expect((await answer(leader, request!.id, false)).status).toBe(204);
    expect(await status(leader, token)).toEqual({ status: 'declined' });
    expect((await answer(leader, request!.id, true)).status).toBe(404);
    expect(await state(leader)).toMatchObject({
      requests: [],
      members: [{ name: 'Chris' }],
    });
    expect(await stored(leader)).not.toContain('Pat');
  });

  it('expires requests nobody answers', async () => {
    const leader = await openGroup();
    const { token } = await ticketFor(leader);
    const [request] = (await state(leader)).requests;
    await edit(leader, 'UPDATE requests SET expires_at = 1');
    expect((await state(leader)).requests).toEqual([]);
    expect((await poll(leader, token)).status).toBe(404);
    expect((await answer(leader, request!.id, true)).status).toBe(404);
    await runDurableObjectAlarm(env.GROUP_ROOM.getByName(leader.group.code));
    expect(await stored(leader)).not.toContain('Pat');
  });

  it('needs the right token to follow a request, and membership to answer it', async () => {
    const [leader, other] = [await openGroup(), await openGroup()];
    const { token } = await ticketFor(leader);
    const [request] = (await state(leader)).requests;
    expect((await poll(leader, 'wrong')).status).toBe(404);
    expect((await poll(leader, '')).status).toBe(404);
    expect((await poll(other, token)).status).toBe(404);
    const outsiders = [token, other.token].map((outsider) =>
      answer({ ...leader, token: outsider }, request!.id, true),
    );
    expect((await Promise.all(outsiders)).map((r) => r.status)).toEqual([
      401, 401,
    ]);
    expect((await open({ ...leader, token: other.token })).status).toBe(401);
    expect(await status(leader, token)).toMatchObject({ status: 'pending' });
  });

  it('lets the asker give up, even right after being admitted', async () => {
    const leader = await openGroup();
    const cancel = (token: string) =>
      call('DELETE', `/nearby/${leader.group.id}/requests/me`, { token });
    const [first, second] = [
      await ticketFor(leader, 'Pat'),
      await ticketFor(leader, 'Sam'),
    ];
    await cancel(first.token);
    const { requests } = await state(leader);
    expect(requests.map(({ name }) => name)).toEqual(['Sam']);
    await answer(leader, requests[0]!.id, true);
    await cancel(second.token);
    expect((await state(leader)).members).toHaveLength(1);
  });

  it('caps how many can wait', async () => {
    const leader = await openGroup();
    const responses = await Promise.all(
      Array.from({ length: 12 }, () => ask(leader)),
    );
    expect(responses.filter(({ status }) => status === 201)).toHaveLength(10);
    expect(responses.filter(({ status }) => status === 409)).toHaveLength(2);
  });

  it('limits how often one address can look around', async () => {
    const responses = await Promise.all(
      // Enough to go over the limit even if a new minute starts halfway.
      Array.from({ length: 130 }, () =>
        call('POST', '/nearby', { body: HERE, ip: '192.0.2.1' }),
      ),
    );
    expect(responses.some(({ status }) => status === 429)).toBe(true);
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
          token: organizerToken,
          body,
        })
      ).status,
    ).toBe(201);
    expect(
      (await (await call('GET', '/announcements')).json<Announcement[]>())[0],
    ).toMatchObject(body);
  });
});
