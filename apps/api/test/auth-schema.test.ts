import { env } from 'cloudflare:workers';
import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { getMigrations } from 'better-auth/db/migration';
import { expect, it } from 'vitest';
import { createAuth } from '../src/accounts/auth';

const { TEST_MIGRATIONS: migrations } = env as unknown as {
  TEST_MIGRATIONS: D1Migration[];
};
const isAuth = ({ name }: D1Migration) => name.startsWith('0006');

it('moves accounts to the sign-in library’s tables, which are as it wants them', async () => {
  await applyD1Migrations(
    env.DB,
    migrations.slice(0, migrations.findIndex(isAuth)),
  );
  const at = Date.UTC(2026, 11, 1, 12);
  await env.DB.batch(
    [
      `INSERT INTO users VALUES ('pat', ${at}, ${at})`,
      "INSERT INTO emails VALUES ('pat@example.com', 'pat')",
      `INSERT INTO sessions VALUES ('hash', 'pat', ${at})`,
      `INSERT INTO sign_in_codes VALUES ('a', 'b', 'pat@example.com', 0, ${at})`,
      "INSERT INTO registrations VALUES (1, 2027, '1', 'sam@example.com', 'Sam', '', 1)",
      "INSERT INTO links VALUES ('pat', 1)",
      `INSERT INTO access_requests VALUES ('pat', 2027, 'Pat', '', 'approved', ${at})`,
      `INSERT INTO devices (token, platform, sandbox, registered_at, session) VALUES ('phone', 'android', 0, ${at}, 'hash')`,
    ].map((sql) => env.DB.prepare(sql)),
  );
  await applyD1Migrations(env.DB, migrations);

  const read = async (table: string) =>
    (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results;
  expect(await read('"user"')).toEqual([
    expect.objectContaining({
      id: 'pat',
      email: 'pat@example.com',
      emailVerified: 1,
      createdAt: new Date(at).toISOString(),
    }),
  ]);
  expect(await read('registration_links')).toEqual([
    { user_id: 'pat', registration_id: 1 },
  ]);
  expect(await read('join_requests')).toEqual([
    expect.objectContaining({ user_id: 'pat', status: 'approved' }),
  ]);
  expect(await read('devices')).toEqual([
    expect.objectContaining({ token: 'phone', session: null }),
  ]);
  const old = ['users', 'emails', 'sessions', 'links', 'access_requests'];
  expect(await Promise.all([...old, 'sign_in_codes'].map(read))).toEqual(
    Array.from({ length: 6 }, () => []),
  );

  const { toBeCreated, toBeAdded } = await getMigrations(
    createAuth(env, 'https://api.test').options,
  );
  expect([toBeCreated, toBeAdded]).toEqual([[], []]);
});
