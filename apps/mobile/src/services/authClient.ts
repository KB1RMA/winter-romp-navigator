import { expoClient } from '@better-auth/expo/client';
import type { Provider } from '@romp/shared';
import { createAuthClient } from 'better-auth/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { sessionIn, SIGNED_IN_URL } from '@/model/signIn';
import { ApiError, BASE, NO_CONNECTION } from './api';
import { passkeys } from './passkey';

/**
 * The library's cookies, for as long as one sign-in takes. What lasts is the session, and
 * storage/accountState.ts is the only place that keeps it.
 */
const jar = new Map<string, string>();
const storage = {
  getItem: (key: string) => jar.get(key) ?? null,
  setItem: (key: string, value: string) => {
    jar.set(key, value);
  },
  getItemAsync: (key: string) => Promise.resolve(jar.get(key) ?? null),
  setItemAsync: (key: string, value: string) => {
    jar.set(key, value);

    return Promise.resolve();
  },
};

const client = createAuthClient({
  baseURL: `${BASE}/auth`,
  fetchOptions: { timeout: 15_000 },
  plugins: [
    expoClient({ scheme: 'romp', storage, disableCache: true }),
    emailOTPClient(),
  ],
});

type Answer<T> = {
  data?: T | null;
  error: {
    code?: string | undefined;
    message?: string | undefined;
    status: number;
  } | null;
};

/** The library's own words for these, such as "Invalid OTP", mean little to most people. */
const PLAINER: Record<string, string> = {
  INVALID_OTP: "That code isn't right. Check the email and try again.",
  OTP_EXPIRED: 'That code has expired. Send another one.',
  TOO_MANY_ATTEMPTS: 'Too many wrong tries. Send another code.',
  PASSKEY_NOT_FOUND:
    'That passkey was removed from the account. Sign in another way.',
  CHALLENGE_NOT_FOUND: 'That took too long. Try again.',
};

/** The library returns what the server refuses, and throws when there is no signal. */
const askFor = async <T>(asking: Promise<Answer<T>>) => {
  const { data, error } = await asking.catch(() => {
    throw new ApiError(NO_CONNECTION, 0);
  });
  if (error)
    throw new ApiError(
      PLAINER[error.code ?? ''] ?? error.message ?? 'Something went wrong',
      error.status,
    );

  return data;
};

/** For requests whose answer is only that they worked. */
const ask = async (asking: Promise<Answer<unknown>>) => {
  await askFor(asking);
};

const as = (token: string) => ({
  headers: { Authorization: `Bearer ${token}` },
});

const session = async () => sessionIn(await client.getCookie());

/** Signing in, all of it through the Better Auth library. See docs/accounts.md. */
export const authClient = {
  sendCode: (email: string) =>
    ask(client.emailOtp.sendVerificationOtp({ email, type: 'sign-in' })),
  /** Returns the new session. */
  finishWithCode: async (email: string, otp: string) => {
    jar.clear();
    await ask(client.signIn.emailOtp({ email, otp }));

    return session();
  },
  /** Opens the provider in a browser. Null if they closed it, or were told there what went wrong. */
  signInWith: async (provider: Provider) => {
    jar.clear();
    await ask(client.signIn.social({ provider, callbackURL: SIGNED_IN_URL }));

    return session();
  },
  /** Returns the new session, or null if they closed the sheet. */
  signInWithPasskey: async () => {
    jar.clear();
    const options = await askFor(
      client.$fetch('/passkey/generate-authenticate-options', {
        method: 'GET',
      }),
    );
    const response = await passkeys.get(options);
    if (!response) return null;
    await ask(
      client.$fetch('/passkey/verify-authentication', {
        method: 'POST',
        body: { response },
      }),
    );

    return session();
  },
  /** Returns false if they closed the sheet. */
  addPasskey: async (token: string) => {
    jar.clear();
    const options = await askFor(
      client.$fetch('/passkey/generate-register-options', {
        method: 'GET',
        ...as(token),
      }),
    );
    const response = await passkeys.create(options);
    if (!response) return false;
    await ask(
      client.$fetch('/passkey/verify-registration', {
        method: 'POST',
        body: { response },
        ...as(token),
      }),
    );

    return true;
  },
  /** Resolves when the browser closes, whether or not it worked. */
  connect: (token: string, provider: Provider) => {
    jar.clear();

    return ask(
      client.linkSocial({ provider, callbackURL: SIGNED_IN_URL }, as(token)),
    );
  },
  sendChangeCode: (token: string, newEmail: string) =>
    ask(client.emailOtp.requestEmailChange({ newEmail }, as(token))),
  changeEmail: (token: string, newEmail: string, otp: string) =>
    ask(client.emailOtp.changeEmail({ newEmail, otp }, as(token))),
};
