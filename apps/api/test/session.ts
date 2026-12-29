import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { createAuth } from '../src/accounts/auth';
import { eventYear } from '../src/accounts/event-year';
import { addRole, ADMIN } from '../src/accounts/roles';

const ORIGIN = 'https://api.test';

export const migrate = () =>
  applyD1Migrations(
    env.DB,
    (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS,
  );

/** A real session, made by the library the way it does for someone who typed the right code. */
export const sessionFor = async (email = 'attendee@example.com') => {
  const { api } = createAuth(env, ORIGIN);
  const otp = await api.createVerificationOTP({
    body: { email, type: 'sign-in' },
  });
  const { headers } = await api.signInEmailOTP({
    body: { email, otp },
    asResponse: true,
  });

  return headers.get('set-auth-token') ?? '';
};

/** Lets someone in, as an administrator approving them would. */
export const approve = (email: string) =>
  env.DB.prepare(
    `INSERT OR REPLACE INTO join_requests (user_id, year, name, message, status, created_at)
     SELECT "id", ?, '', '', 'approved', 0 FROM "user" WHERE "email" = ?`,
  )
    .bind(eventYear(), email)
    .run();

/** A session that may do everything an organizer does. */
export const administratorSession = async (email = 'organizer@example.com') => {
  await addRole(env.DB, email, ADMIN);

  return sessionFor(email);
};

/** For tests about something else: a database, and an attendee signed in to it. */
export const signedInDatabase = async () => {
  await migrate();
  const session = await sessionFor();
  await approve('attendee@example.com');

  return session;
};
