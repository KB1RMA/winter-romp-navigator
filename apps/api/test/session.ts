import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { createAuth } from '../src/accounts/auth';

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

/** For tests about something else: a database, and an attendee signed in to it. */
export const signedInDatabase = async () => {
  await migrate();

  return sessionFor();
};
