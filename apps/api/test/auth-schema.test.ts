import { env } from 'cloudflare:workers';
import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { getMigrations } from 'better-auth/db/migration';
import { expect, it } from 'vitest';
import { createAuth } from '../src/accounts/auth';

const { TEST_MIGRATIONS: migrations } = env as unknown as {
  TEST_MIGRATIONS: D1Migration[];
};
/** What the previous version writes when someone signs in and turns on notifications. */
const SIGN_IN_BEFORE = [
  "INSERT INTO users VALUES ('late', 0, 0)",
  "INSERT INTO emails VALUES ('late@example.com', 'late')",
  "INSERT INTO sessions VALUES ('late-hash', 'late', 0)",
  "INSERT INTO devices (token, platform, sandbox, registered_at, session) VALUES ('late-phone', 'ios', 0, 0, 'late-hash')",
];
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

it('leaves the previous version working until the new one is live', async () => {
  await env.DB.batch(SIGN_IN_BEFORE.map((sql) => env.DB.prepare(sql)));
  const saved = await env.DB.prepare(
    `SELECT emails.email FROM sessions JOIN emails USING (user_id)
     JOIN devices ON devices.session = sessions.token_hash`,
  ).first();
  expect(saved).toEqual({ email: 'late@example.com' });
});
