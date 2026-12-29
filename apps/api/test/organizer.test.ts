import type {
  AdminGroup,
  Announcement,
  FlaggedReport,
  GroupState,
  Membership,
} from '@romp/shared';
import { exports } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { administratorSession, signedInDatabase } from './session';

let session = '';
let organizerToken = '';

const call = (
  method: string,
  path: string,
  {
    body,
    token,
    headers,
  }: { body?: unknown; token?: string; headers?: object } = {},
) =>
  exports.default.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'X-Session': session,
        'CF-Connecting-IP': crypto.randomUUID(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? null : JSON.stringify(body),
    }),
  );

const asOrganizer = (method: string, path: string, body?: unknown) =>
  call(method, path, { body, token: organizerToken });

beforeAll(async () => {
  session = await signedInDatabase();
  organizerToken = await administratorSession();
});

describe('every group', () => {
  it('shows counts for unpublished groups, and nothing that finds or names anyone', async () => {
    const { group, token } = await (
      await call('POST', '/groups', {
        body: {
          group: { name: 'Quiet Ones', tag: 'slow' },
          member: { name: 'Dana' },
        },
      })
    ).json<Membership>();
    const at = Date.now();
    await call('PUT', `/groups/${group.code}/position`, {
      token,
      body: { lat: 44.61, lon: -69.465, accuracy: 10, at },
    });

    const response = await asOrganizer('GET', '/organizer/groups');
    const text = await response.clone().text();

    expect(await response.json<AdminGroup[]>()).toContainEqual({
      id: group.id,
      name: 'Quiet Ones',
      tag: 'slow',
      published: false,
      sharing: 1,
      onTrails: 1,
      at,
      flags: 0,
      removed: false,
      simulated: false,
    });
    expect(text).not.toContain('Dana');
    expect(text).not.toContain(group.code);
    expect(text).not.toContain('44.61');
  });
});

describe('every report', () => {
  it('lists reports nobody has flagged', async () => {
    const id = crypto.randomUUID();
    await call('PUT', `/reports/${id}`, {
      headers: { 'X-Reporter': 'a'.repeat(64) },
      body: {
        obstacle: { placeId: 'the-ledge' },
        condition: 'hard',
        at: Date.now(),
      },
    });

    const listed = await (
      await asOrganizer('GET', '/organizer/reports/all')
    ).json<FlaggedReport[]>();

    expect(listed).toContainEqual(expect.objectContaining({ id, flags: 0 }));
  });
});

describe('news', () => {
  it('can be changed and deleted', async () => {
    const { id } = await (
      await asOrganizer('POST', '/organizer/announcements', { title: 'Lunch' })
    ).json<Announcement>();
    const list = async () =>
      (await asOrganizer('GET', '/organizer/announcements')).json<
        Announcement[]
      >();

    await asOrganizer('PUT', `/organizer/announcements/${id}`, {
      title: 'Lunch at noon',
    });
    expect(await list()).toContainEqual(
      expect.objectContaining({ id, title: 'Lunch at noon' }),
    );

    const removed = await asOrganizer(
      'DELETE',
      `/organizer/announcements/${id}`,
    );
    expect(removed.status).toBe(204);
    expect(await list()).toEqual([]);
    const again = await asOrganizer('DELETE', `/organizer/announcements/${id}`);
    expect(again.status).toBe(404);
  });
});

describe('a browser watching a group', () => {
  const join = async (code: string, name: string, watching?: boolean) =>
    (
      await call('POST', `/groups/${code}/members`, {
        body: { name, watching },
      })
    ).json<Membership>();
  const start = async () =>
    (
      await call('POST', '/groups', {
        body: { group: { name: 'Watched' }, member: { name: 'Phone' } },
      })
    ).json<Membership>();
  const leave = ({ group, token }: Membership) =>
    call('DELETE', `/groups/${group.code}/members/me`, { token });

  it('never leads, even when it joined first', async () => {
    const phone = await start();
    const { code } = phone.group;
    const browser = await join(code, 'Laptop', true);
    await join(code, 'Friend');
    await leave(phone);
    const { members } = await (
      await call('GET', `/groups/${code}`, { token: browser.token })
    ).json<GroupState>();

    expect(members).toMatchObject([
      { name: 'Laptop', leader: false, watching: true },
      { name: 'Friend', leader: true, watching: false },
    ]);
  });

  it('does not keep a group going', async () => {
    const phone = await start();
    const browser = await join(phone.group.code, 'Laptop', true);
    await leave(phone);
    const after = await call('GET', `/groups/${phone.group.code}`, {
      token: browser.token,
    });

    expect(after.status).toBe(401);
  });

  it('leaves an unpublished group that is not sharing off the list', async () => {
    const { group } = await start();
    const groups = await (
      await asOrganizer('GET', '/organizer/groups')
    ).json<AdminGroup[]>();

    expect(groups.map(({ id }) => id)).not.toContain(group.id);
  });
});
