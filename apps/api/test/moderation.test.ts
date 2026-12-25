import {
  type FlaggedGroup,
  type GroupState,
  isAllowedText,
  LANGUAGE_REFUSAL,
  type Membership,
  type NearbyGroup,
  type PublishedGroup,
} from '@romp/shared';
import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { signedInDatabase } from './session';

const HERE = { lat: 44.61, lon: -69.465, accuracy: 10 };
const ANN = 'a'.repeat(64);
const BEN = 'b'.repeat(64);

type Options = {
  body?: unknown;
  token?: string;
  as?: string;
  event?: string;
  session?: string;
};

const call = (method: string, path: string, options: Options = {}) =>
  exports.default.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'X-Event-Code': options.event ?? 'test-event',
        'X-Session': options.session ?? session,
        // A fresh address each time, so these never run into the rate limits.
        'CF-Connecting-IP': crypto.randomUUID(),
        ...(options.as ? { 'X-Reporter': options.as } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? null : JSON.stringify(options.body),
    }),
  );

const createGroup = async (name = 'Series Trucks') =>
  (
    await call('POST', '/groups', {
      body: { group: { name, tag: 'slow' }, member: { name: 'Chris' } },
    })
  ).json<Membership>();

const join = async (code: string, name = 'Pat') =>
  (
    await call('POST', `/groups/${code}/members`, { body: { name } })
  ).json<Membership>();

const state = async ({ group, token }: Membership) =>
  (await call('GET', `/groups/${group.code}`, { token })).json<GroupState>();

const change = ({ group, token }: Membership, body: object) =>
  call('PATCH', `/groups/${group.code}`, { token, body });

/** Published, open to people nearby, and sharing, so outsiders can see it. */
const visibleGroup = async (name?: string) => {
  const leader = await createGroup(name);
  const { group, token } = leader;
  await change(leader, { published: true });
  await call('PUT', `/groups/${group.code}/position`, {
    token,
    body: { ...HERE, at: Date.now() },
  });
  await call('PUT', `/groups/${group.code}/nearby`, { token, body: HERE });

  return leader;
};

/** Where outsiders can see a group. */
const seen = async ({ group }: Membership) => {
  const published = await (
    await call('GET', '/event/groups')
  ).json<PublishedGroup[]>();
  const nearby = await (
    await call('POST', '/nearby', { body: HERE })
  ).json<NearbyGroup[]>();

  return [published, nearby].map((list) =>
    list.some(({ id }) => id === group.id),
  );
};

const flag = ({ group }: Membership, as: string) =>
  call('POST', `/event/groups/${group.id}/flag`, { as });

const organize = (method: string, path: string, token = 'test-organizer') =>
  call(method, `/organizer/groups/${path}`, { token });

const flagged = async ({ group }: Membership) =>
  (await (await organize('GET', 'flagged')).json<FlaggedGroup[]>()).find(
    ({ id }) => id === group.id,
  );

let session = '';
beforeAll(async () => {
  session = await signedInDatabase();
});

describe('the word filter', () => {
  it('matches whole words only', () => {
    [
      'Spicy Trucks',
      'retarded timing',
      'Scunthorpe',
      'Shitake',
      'Coon Brook',
      'Tranny Droppers',
      '',
    ].forEach((text) => {
      expect([text, isAllowedText(text)]).toEqual([text, true]);
    });
    ['SHIT', 'the fuck-ups', 'a_cunt', 'Fúck', 'fu\u200bck it'].forEach(
      (text) => {
        expect([text, isAllowedText(text)]).toEqual([text, false]);
      },
    );
  });

  it('refuses bad words wherever people are named', async () => {
    const leader = await visibleGroup();
    const { code, id } = leader.group;
    const bad = 'Shit';
    const good = { name: 'Pat', truck: '90' };
    const responses = await Promise.all([
      ...[
        { group: { name: bad }, member: good },
        { group: { name: 'Fine', tag: bad }, member: good },
        { group: { name: 'Fine' }, member: { name: bad } },
        { group: { name: 'Fine' }, member: { name: 'Pat', truck: bad } },
      ].map((body) => call('POST', '/groups', { body })),
      call('POST', `/groups/${code}/members`, { body: { name: bad } }),
      call('POST', `/groups/${code}/members`, {
        body: { name: 'Pat', truck: bad },
      }),
      call('POST', `/nearby/${id}/requests`, {
        body: { member: { name: bad }, position: HERE },
      }),
      change(leader, { name: bad }),
      change(leader, { tag: bad }),
    ]);
    expect(responses.map(({ status }) => status)).toEqual(
      responses.map(() => 400),
    );
    expect(await responses[0].json()).toEqual({ error: LANGUAGE_REFUSAL });
    const group = await state(leader);
    expect(group).toMatchObject({ name: 'Series Trucks', tag: 'slow' });
    expect(group.members).toHaveLength(1);
    expect(group.requests).toEqual([]);
  });
});

describe('removing a member', () => {
  const remove = ({ group, token }: Membership, memberId: string) =>
    call('DELETE', `/groups/${group.code}/members/${memberId}`, { token });

  it('is for the leader, and shuts the removed phone out', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code);
    const other = await join(leader.group.code, 'Sam');
    const socket = (
      await exports.default.fetch(
        new Request(`https://api.test/v1/groups/${leader.group.code}/live`, {
          headers: {
            Upgrade: 'websocket',
            'Sec-WebSocket-Protocol': `romp, ${friend.token}`,
          },
        }),
      )
    ).webSocket!;
    const closed = vi.fn<(code: number) => void>();
    socket.addEventListener('close', ({ code }) => {
      closed(code);
    });
    socket.accept();

    expect((await remove(friend, other.memberId)).status).toBe(403);
    expect((await remove(leader, crypto.randomUUID())).status).toBe(404);
    expect((await remove(leader, friend.memberId)).status).toBe(204);
    await vi.waitFor(() => {
      expect(closed).toHaveBeenCalledWith(4001);
    });
    expect(
      (
        await call('GET', `/groups/${leader.group.code}`, {
          token: friend.token,
        })
      ).status,
    ).toBe(401);
    expect((await state(leader)).members.map(({ name }) => name)).toEqual([
      'Chris',
      'Sam',
    ]);
  });

  it('still lets anyone leave as `me`', async () => {
    const leader = await createGroup();
    const friend = await join(leader.group.code);
    expect((await remove(friend, 'me')).status).toBe(204);
    expect((await state(leader)).members).toHaveLength(1);
  });
});

describe('flagging a group', () => {
  it('hides it from outsiders after two reporters, and not from members', async () => {
    const leader = await visibleGroup('Twice');
    expect((await flag(leader, ANN)).status).toBe(204);
    expect((await flag(leader, ANN)).status).toBe(204);
    expect(await seen(leader)).toEqual([true, true]);
    expect(await flagged(leader)).toEqual({
      id: leader.group.id,
      name: 'Twice',
      tag: 'slow',
      flags: 1,
      removed: false,
    });
    await flag(leader, BEN);
    expect(await seen(leader)).toEqual([false, false]);
    expect((await state(leader)).name).toBe('Twice');
  });

  it('needs the event code, a reporter and a real group', async () => {
    const leader = await visibleGroup();
    const path = `/event/groups/${leader.group.id}/flag`;
    expect((await call('POST', path)).status).toBe(400);
    expect((await call('POST', path, { as: ANN, event: 'nope' })).status).toBe(
      401,
    );
    expect(
      (await call('POST', '/event/groups/nothing/flag', { as: ANN })).status,
    ).toBe(404);
  });

  it('stays visible once an organizer keeps it, until it changes', async () => {
    const leader = await visibleGroup('Kept');
    const both = () => Promise.all([ANN, BEN].map((as) => flag(leader, as)));
    await both();
    expect((await organize('POST', `${leader.group.id}/keep`)).status).toBe(
      204,
    );
    await both();
    expect(await seen(leader)).toEqual([true, true]);
    expect(await flagged(leader)).toBeUndefined();

    // Publishing or sharing again changes neither name nor tag.
    await change(leader, { published: true });
    await both();
    expect(await seen(leader)).toEqual([true, true]);

    await change(leader, { tag: 'fast' });
    await change(leader, { tag: 'slow' });
    await both();
    expect(await seen(leader)).toEqual([false, false]);
  });

  it('can be removed by organizers for as long as it exists', async () => {
    const leader = await visibleGroup();
    const { id } = leader.group;
    expect((await organize('DELETE', id, 'guess')).status).toBe(401);
    expect((await organize('GET', 'flagged', 'guess')).status).toBe(401);
    expect((await organize('POST', `${id}/keep`, 'guess')).status).toBe(401);
    expect((await organize('DELETE', id)).status).toBe(204);
    await change(leader, { name: 'New name' });
    await organize('POST', `${id}/keep`);
    expect(await seen(leader)).toEqual([false, false]);
    expect(await flagged(leader)).toMatchObject({ flags: 0, removed: true });
    expect((await state(leader)).published).toBe(true);
    expect((await organize('DELETE', 'nothing')).status).toBe(404);
    expect((await organize('POST', 'nothing/keep')).status).toBe(404);
  });

  it('forgets it all when the group ends', async () => {
    const leader = await visibleGroup();
    await flag(leader, ANN);
    await organize('DELETE', leader.group.id);
    await call('DELETE', `/groups/${leader.group.code}/members/me`, {
      token: leader.token,
    });
    expect(await flagged(leader)).toBeUndefined();
    const rows = await runInDurableObject(
      env.EVENT_HUB.getByName('event'),
      (_, ctx) =>
        ['groups', 'group_flags', 'moderation'].flatMap((table) =>
          ctx.storage.sql
            .exec(
              `SELECT 1 FROM ${table} WHERE ${table === 'groups' ? 'id' : 'group_id'} = ?`,
              leader.group.id,
            )
            .toArray(),
        ),
    );
    expect(rows).toEqual([]);
  });
});
