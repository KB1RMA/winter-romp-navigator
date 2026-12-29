import type { Account, RegisteredUser, RoleMember, Roles } from '@romp/shared';
import { env, exports } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { migrate, sessionFor } from './session';

const call = (method: string, path: string, token: string, body?: unknown) =>
  exports.default.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'CF-Connecting-IP': crypto.randomUUID(),
      },
      body: body === undefined ? null : JSON.stringify(body),
    }),
  );

const account = async (session: string) =>
  (await call('GET', '/account', session)).json<Account>();

let admin = '';

beforeAll(async () => {
  await migrate();
  (env as { ADMIN_EMAILS?: string }).ADMIN_EMAILS = ' Boss@Example.com,';
  admin = await sessionFor('boss@example.com');
});

describe('roles', () => {
  it('makes the addresses in ADMIN_EMAILS administrators, and nobody else', async () => {
    expect(await account(admin)).toMatchObject({
      administrator: true,
      roles: ['admin'],
    });
    expect(await account(await sessionFor('pat@example.com'))).toMatchObject({
      administrator: false,
      roles: [],
      permissions: [],
    });
  });

  it('lets a moderator moderate and send news, and no more', async () => {
    const added = await call('POST', '/admin/roles/members', admin, {
      email: 'mod@example.com',
      role: 'moderator',
    });
    expect(added.status).toBe(201);
    const moderator = await sessionFor('mod@example.com');
    const statusOf = async (path: string) =>
      `${path} ${(await call('GET', path, moderator)).status}`;

    expect(await statusOf('/organizer/groups')).toBe('/organizer/groups 200');
    expect(await statusOf('/organizer/announcements')).toBe(
      '/organizer/announcements 200',
    );
    expect(await statusOf('/admin/registrations')).toBe(
      '/admin/registrations 403',
    );
    expect(await statusOf('/admin/access-requests')).toBe(
      '/admin/access-requests 403',
    );
    expect(await statusOf('/admin/roles')).toBe('/admin/roles 403');

    const { id } = await added.json<RoleMember>();
    await call('DELETE', `/admin/roles/members/${id}`, admin);
    expect(await statusOf('/organizer/groups')).toBe('/organizer/groups 403');
  });

  it('does not let administrators remove themselves, or invent roles', async () => {
    const { id } = await (
      await call('POST', '/admin/roles/members', admin, {
        email: 'second@example.com',
        role: 'admin',
      })
    ).json<RoleMember>();
    const second = await sessionFor('second@example.com');
    expect(
      (await call('DELETE', `/admin/roles/members/${id}`, second)).status,
    ).toBe(409);

    const unknown = await call('POST', '/admin/roles/members', admin, {
      email: 'x@example.com',
      role: 'emperor',
    });
    expect(unknown.status).toBe(404);

    const { members } = await (
      await call('GET', '/admin/roles', admin)
    ).json<Roles>();
    expect(members).toContainEqual({
      id: null,
      email: 'boss@example.com',
      role: 'admin',
      addedAt: null,
    });
  });
});

describe('the list of users', () => {
  const users = async () =>
    (await call('GET', '/admin/users', admin)).json<RegisteredUser[]>();
  const userAt = async (address: string) =>
    (await users()).find(({ email }) => email === address);

  it('shows who is waiting, and their role once they have one', async () => {
    await sessionFor('new@example.com');
    expect(await userAt('new@example.com')).toMatchObject({
      status: 'pending',
      roles: [],
    });

    const { id } = await (
      await call('POST', '/admin/roles/members', admin, {
        email: 'new@example.com',
        role: 'moderator',
      })
    ).json<RoleMember>();
    expect(await userAt('new@example.com')).toMatchObject({
      status: 'approved',
      roles: [{ id, role: 'moderator' }],
    });
    expect(await userAt('boss@example.com')).toMatchObject({
      roles: [{ id: null, role: 'admin' }],
    });
  });

  it('is for those who manage people, not moderators', async () => {
    await call('POST', '/admin/roles/members', admin, {
      email: 'helper@example.com',
      role: 'moderator',
    });
    const moderator = await sessionFor('helper@example.com');
    expect((await call('GET', '/admin/users', moderator)).status).toBe(403);
  });
});

describe('the table the previous version writes to', () => {
  it('still gives and takes away the administrator role', async () => {
    const email = 'old@example.com';
    const session = await sessionFor(email);
    await env.DB.prepare(
      'INSERT INTO administrators (email, added_at) VALUES (?, 0)',
    )
      .bind(email)
      .run();
    expect(await account(session)).toMatchObject({ roles: ['admin'] });

    await env.DB.prepare('DELETE FROM administrators WHERE email = ?')
      .bind(email)
      .run();
    expect(await account(session)).toMatchObject({ roles: [] });
  });
});
