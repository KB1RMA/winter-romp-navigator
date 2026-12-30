import type { Provider } from '@romp/shared';
import { waitUntil } from 'cloudflare:workers';
import type { BetterAuthOptions } from 'better-auth';
import { symmetricDecrypt } from 'better-auth/crypto';
import { signJwt } from '../push/jwt';
import { fullName } from './names';

const APPLE = 'https://appleid.apple.com';
/** The version the sign-in library uses. */
const FACEBOOK_GRAPH = 'https://graph.facebook.com/v24.0';
const APPLE_SECRET_SECONDS = 5 * 60;
const TIMEOUT_MS = 10_000;

const appleSettings = ({
  APPLE_SERVICE_ID: serviceId,
  APPLE_TEAM_ID: teamId,
  APPLE_KEY_ID: keyId,
  APPLE_KEY: key,
}: Env) =>
  serviceId && teamId && keyId && key
    ? { serviceId, teamId, keyId, key }
    : null;

const googleSettings = ({
  GOOGLE_CLIENT_ID: clientId,
  GOOGLE_CLIENT_SECRET: clientSecret,
}: Env) => (clientId && clientSecret ? { clientId, clientSecret } : null);

const facebookSettings = ({
  FACEBOOK_APP_ID: clientId,
  FACEBOOK_APP_SECRET: clientSecret,
}: Env) => (clientId && clientSecret ? { clientId, clientSecret } : null);

/** In the order Apple's guidelines want them: its own no lower than the others. */
export const availableProviders = (env: Env): Provider[] => [
  ...(appleSettings(env) ? (['apple'] as const) : []),
  ...(googleSettings(env) ? (['google'] as const) : []),
  ...(facebookSettings(env) ? (['facebook'] as const) : []),
];

/** Apple has no fixed secret: each is a token signed with our key. */
const signAppleSecret = ({
  serviceId,
  teamId,
  keyId,
  key,
}: NonNullable<ReturnType<typeof appleSettings>>) => {
  const now = Math.floor(Date.now() / 1000);

  return signJwt(
    'ES256',
    key,
    { kid: keyId },
    {
      iss: teamId,
      iat: now,
      exp: now + APPLE_SECRET_SECONDS,
      aud: APPLE,
      sub: serviceId,
    },
  );
};

/** A key that cannot be read stops only Apple's sign-in, which the library refuses without a secret. */
const appleSecret = (settings: NonNullable<ReturnType<typeof appleSettings>>) =>
  signAppleSecret(settings).catch((error: unknown) => {
    console.error(
      'APPLE_KEY cannot be used',
      error instanceof Error ? error.message : 'unknown',
    );

    return '';
  });

const isTrue = (value: unknown) => value === true || value === 'true';

/**
 * Registrations and administrators are found by address, so one counts only if the provider
 * vouches for it. Otherwise the account gets a placeholder that can never receive email, and
 * never matches anyone else's account.
 *
 * Of the rest, only a name is kept, and never a picture.
 */
const identity = (
  provider: Provider,
  subject: string,
  email: string | undefined,
  proven: boolean,
  name: string,
) => ({
  name,
  ...(proven && email
    ? { email, emailVerified: true }
    : { email: `${subject}@${provider}.invalid`, emailVerified: false }),
});

/** Google can only vouch for Gmail addresses, and those of organizations it hosts. */
export const googleVouches = ({
  email,
  email_verified: verified,
  hd: hostedDomain,
}: {
  email?: string | undefined;
  email_verified?: unknown;
  hd?: string | undefined;
}) =>
  isTrue(verified) &&
  (Boolean(hostedDomain) || /@gmail\.com$/i.test(email ?? ''));

export const socialProviders = (
  env: Env,
): NonNullable<BetterAuthOptions['socialProviders']> => {
  const apple = appleSettings(env);
  const google = googleSettings(env);
  const facebook = facebookSettings(env);

  return {
    ...(apple && {
      apple: async () => ({
        clientId: apple.serviceId,
        clientSecret: await appleSecret(apple),
        disableIdTokenSignIn: true,
        disableDefaultScope: true,
        scope: ['name', 'email'],
        mapProfileToUser: ({ sub, email, email_verified: verified, name }) =>
          identity('apple', sub, email, isTrue(verified), fullName(name)),
      }),
    }),
    ...(google && {
      google: {
        ...google,
        disableIdTokenSignIn: true,
        disableDefaultScope: true,
        scope: ['openid', 'email', 'profile'],
        includeGrantedScopes: false,
        prompt: 'select_account',
        mapProfileToUser: (profile) =>
          identity(
            'google',
            profile.sub,
            profile.email,
            googleVouches(profile),
            fullName(profile.given_name, profile.family_name) ||
              fullName(profile.name),
          ),
      },
    }),
    ...(facebook && {
      facebook: {
        ...facebook,
        disableIdTokenSignIn: true,
        disableDefaultScope: true,
        // Facebook does not say whether it confirmed an address, so ours never asks for it.
        scope: ['public_profile'],
        mapProfileToUser: (profile) =>
          identity(
            'facebook',
            'sub' in profile ? profile.sub : profile.id,
            undefined,
            false,
            '',
          ),
      },
    }),
  };
};

export type ConnectedAccount = {
  providerId: string;
  accountId: string;
  refreshToken?: string | null | undefined;
};

const revokeApple = async (env: Env, { refreshToken }: ConnectedAccount) => {
  const settings = appleSettings(env);
  if (!settings || !refreshToken) return null;

  return fetch(`${APPLE}/auth/revoke`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: settings.serviceId,
      client_secret: await appleSecret(settings),
      token: await symmetricDecrypt({
        key: env.AUTH_SECRET,
        data: refreshToken,
      }),
      token_type_hint: 'refresh_token',
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
};

const revokeFacebook = (env: Env, { accountId }: ConnectedAccount) => {
  const settings = facebookSettings(env);
  if (!settings) return Promise.resolve(null);

  return fetch(
    `${FACEBOOK_GRAPH}/${encodeURIComponent(accountId)}/permissions`,
    {
      method: 'DELETE',
      headers: {
        authorization: `Bearer ${settings.clientId}|${settings.clientSecret}`,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
};

const revoke = async (env: Env, account: ConnectedAccount) => {
  const response =
    account.providerId === 'apple'
      ? await revokeApple(env, account)
      : account.providerId === 'facebook'
        ? await revokeFacebook(env, account)
        : null;
  // Always read the body: an unread one holds its connection open.
  await response?.text();
  if (response && !response.ok)
    throw new Error(`${account.providerId} answered ${response.status}`);
};

/**
 * Tells the provider that someone disconnected it or deleted their account. Google is left out:
 * that takes a token, and we keep none of theirs. Nobody has to wait for this, or loses their
 * right to delete the account when it fails.
 */
export const revokeLater = (env: Env, account: ConnectedAccount) => {
  waitUntil(
    revoke(env, account).catch((error: unknown) => {
      console.error(
        `Could not revoke a sign-in with ${account.providerId}`,
        error instanceof Error ? error.message : 'unknown',
      );
    }),
  );
};
