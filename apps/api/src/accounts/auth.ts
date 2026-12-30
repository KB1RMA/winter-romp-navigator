import { expo } from '@better-auth/expo';
import { betterAuth } from 'better-auth';
import { bearer, emailOTP } from 'better-auth/plugins';
import { waitUntil } from 'cloudflare:workers';
import { emailProblem, emailSender } from './email';
import { fail } from './fail';
import { fullName } from './names';
import { notifyOfSignUp } from './notices';
import { passkeyPlugin } from './passkeys';
import { availableProviders, revokeLater, socialProviders } from './providers';

export const AUTH_PATH = '/v1/auth';
/** Where people land when a provider sends them back with an error. */
export const PROBLEM_PATH = '/account/problem';

export const DAY_MS = 24 * 60 * 60_000;
const DAY_SECONDS = 24 * 60 * 60;
export const SESSION_SECONDS = 180 * DAY_SECONDS;
export const CODE_MINUTES = 10;
const CODE_ATTEMPTS = 5;
/** The library would quietly use a well-known secret in place of an empty one. */
const MIN_SECRET_LENGTH = 32;

/**
 * Worded and laid out so that mail apps recognize the code: Gmail offers to copy it, and Apple's
 * keyboard to type it. Neither documents a format, so keep the words "verification code", the code
 * on a line of its own, and no other long number. See docs/accounts.md.
 */
export const codeEmail = (code: string) => {
  const intro = 'Your No Whining verification code is:';
  const rules = `It works once, for the next ${CODE_MINUTES} minutes.`;
  const ignore = 'If you did not ask for it, you can ignore this email.';

  return {
    subject: `${code} is your No Whining verification code`,
    text: [intro, code, rules, ignore].join('\n\n'),
    // No colors, so that mail apps can apply their own dark theme.
    html: `<!doctype html>
<html lang="en">
<body style="font: 17px/1.5 -apple-system, 'Segoe UI', Roboto, sans-serif">
<p>${intro}</p>
<p style="font-size: 32px; font-weight: 700; letter-spacing: 4px">${code}</p>
<p>${rules}</p>
<p>${ignore}</p>
</body>
</html>`,
  };
};

/** Only for addresses added to an account. Codes to sign in are sent by ./sign-in.ts. */
const sendChangeCode = (env: Env, to: string, code: string) => {
  const send = emailSender(env);
  if (!send) return;
  // Not awaited: how long this takes would tell whether the address has an account already.
  waitUntil(
    send({ to, ...codeEmail(code) }).catch((error: unknown) => {
      console.error('Code was not sent', emailProblem(error));
    }),
  );
};

const touchUser = (env: Env, userId: string) =>
  env.DB.prepare('UPDATE "user" SET "updatedAt" = ? WHERE "id" = ?')
    .bind(new Date().toISOString(), userId)
    .run()
    .then(() => undefined);

/** Tokens of theirs we have no use for. Apple's refresh token is needed to revoke it later. */
const withoutTokens = (providerId: string | undefined) => ({
  data: {
    accessToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
    idToken: null,
    scope: null,
    ...(providerId === 'apple' || !providerId ? {} : { refreshToken: null }),
  },
});

type AuthSettings = {
  /** Leave them out where nobody can use one: setting up Apple's signs a token every time. */
  withProviders?: boolean;
  /** For the stores' reviewers: see ./sign-in.ts. */
  fixedCode?: string | undefined;
};

/** The generated type says it is always there, but someone has to set it first. */
export const hasSecret = ({ AUTH_SECRET }: Partial<Env>) =>
  (AUTH_SECRET?.length ?? 0) >= MIN_SECRET_LENGTH;

/**
 * Better Auth, which does all of the signing in. `origin` is where this server was reached.
 * See docs/accounts.md for what is set here and why.
 */
export const createAuth = (
  env: Env,
  origin: string,
  { withProviders = true, fixedCode }: AuthSettings = {},
) => {
  if (!hasSecret(env)) throw fail(503, 'Signing in is not set up yet');

  return betterAuth({
    appName: 'No Whining',
    baseURL: origin,
    basePath: AUTH_PATH,
    secret: env.AUTH_SECRET,
    database: env.DB,
    trustedOrigins: ['romp://'],
    telemetry: { enabled: false },
    // Cloudflare's limits, in ./http.ts and ./sign-in.ts, hold across the whole network.
    rateLimit: { enabled: false },
    onAPIError: { errorURL: `${origin}${PROBLEM_PATH}` },
    advanced: {
      ipAddress: { disableIpTracking: true },
      // The library turns both checks off when it thinks it is being tested.
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    session: {
      expiresIn: SESSION_SECONDS,
      updateAge: DAY_SECONDS,
      // Nobody has a password to repeat, so an old session can still delete the account.
      freshAge: 0,
    },
    user: { deleteUser: { enabled: true } },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        // For connecting on purpose. Addresses that are not proven never match anyone's.
        trustedProviders: availableProviders(env),
        allowDifferentEmails: true,
      },
    },
    socialProviders: withProviders ? socialProviders(env) : {},
    databaseHooks: {
      user: {
        create: {
          // Empty unless Apple or Google gave one: see ./providers.ts.
          before: ({ name }) =>
            Promise.resolve({ data: { name: fullName(name), image: null } }),
          // Not awaited: signing up must not wait for, or fail with, our email.
          after: ({ id, email, name }) => {
            waitUntil(
              notifyOfSignUp(env, { id, email, name }).catch(
                (error: unknown) => {
                  console.error('Sign-up notice failed', emailProblem(error));
                },
              ),
            );

            return Promise.resolve();
          },
        },
      },
      session: {
        create: {
          before: () =>
            Promise.resolve({ data: { ipAddress: null, userAgent: null } }),
          after: ({ userId }) => touchUser(env, userId),
        },
        update: { after: ({ userId }) => touchUser(env, userId) },
      },
      account: {
        create: {
          before: ({ providerId }) =>
            Promise.resolve(withoutTokens(providerId)),
        },
        update: {
          before: ({ providerId }) =>
            Promise.resolve(withoutTokens(providerId)),
        },
        delete: {
          after: (account) => {
            revokeLater(env, account);

            return Promise.resolve();
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: CODE_ATTEMPTS,
        // Six digits are quick to guess from a hash. This takes the secret as well.
        storeOTP: 'encrypted',
        changeEmail: { enabled: true },
        generateOTP: () => fixedCode,
        sendVerificationOTP: ({ email, otp, type }) => {
          if (type === 'change-email') sendChangeCode(env, email, otp);

          return Promise.resolve();
        },
      }),
      // For the app, which sends its session in a header. It must carry our signature.
      bearer({ requireSignature: true }),
      expo(),
      passkeyPlugin(env, origin),
    ],
  });
};
