import { Provider } from '@romp/shared';
import { AUTH_PATH, createAuth } from './auth';

export const APP_SCHEME = 'romp:';
export const CONNECT_PATH = '/account/connect';

/** Where each provider asks people. The app's browser is sent to nothing else on their sites. */
const AUTHORIZE_URLS: Record<Provider, string> = {
  apple: 'https://appleid.apple.com/auth/authorize',
  google: 'https://accounts.google.com/o/oauth2/v2/auth',
  facebook: 'https://www.facebook.com/v24.0/dialog/oauth',
};

type Started = {
  provider: Provider;
  /** The account it will be connected to, or null for signing in. */
  connectTo: string | null;
};

/** What the app started when it was given this provider's address, or null if it was not. */
export const startedInApp = async (
  env: Env,
  authorizationUrl: string,
): Promise<Started | null> => {
  if (!URL.canParse(authorizationUrl)) return null;
  const { origin, pathname, searchParams } = new URL(authorizationUrl);
  const provider = Provider.options.find(
    (candidate) => AUTHORIZE_URLS[candidate] === origin + pathname,
  );
  if (!provider) return null;

  // Where the library keeps what it needs when someone comes back.
  const { internalAdapter } = await createAuth(env, origin, {
    withProviders: false,
  }).$context;
  const saved = await internalAdapter.findVerificationValue(
    `auth-state:${searchParams.get('state') ?? ''}`,
  );
  if (!saved || new Date(saved.expiresAt) < new Date()) return null;
  const { callbackURL, link } = JSON.parse(saved.value) as {
    callbackURL: string;
    link?: { userId: string };
  };

  return callbackURL.startsWith(APP_SCHEME)
    ? { provider, connectTo: link?.userId ?? null }
    : null;
};

/** Gives the browser the cookie it has to come back with, and sends it to the provider. */
export const openProvider = (
  env: Env,
  origin: string,
  authorizationURL: string,
) =>
  createAuth(env, origin).handler(
    new Request(
      `${origin}${AUTH_PATH}/expo-authorization-proxy?${new URLSearchParams({ authorizationURL }).toString()}`,
    ),
  );
