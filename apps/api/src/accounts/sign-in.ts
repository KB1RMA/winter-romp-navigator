import {
  DisconnectProvider,
  FinishPasskeySignIn,
  FinishEmailChange,
  FinishSignIn,
  NewPasskey,
  type SignInOptions,
  StartEmailChange,
  StartSignIn,
  StartWithProvider,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { HTTPException } from 'hono/http-exception';
import { AUTH_PATH, createAuth, PROBLEM_PATH } from './auth';
import {
  APP_SCHEME,
  CONNECT_PATH,
  openProvider,
  startedInApp,
} from './browser';
import { requireCodeAllowance, sendSignInCode } from './codes';
import { emailSender } from './email';
import { holdAppleName, withAppleName } from './names';
import {
  type AccountsApp,
  authLimit,
  bearer,
  fail,
  parseBody,
  signedIn,
  signInLimit,
} from './http';
import { MAX_PASSKEYS, passkeyPlatforms, passkeysOf } from './passkeys';
import { availableProviders } from './providers';
import { connectionsOf, disconnect } from './sessions';

export const signInOptions = (env: Env): SignInOptions => ({
  email: emailSender(env) !== null,
  providers: availableProviders(env),
  passkeys: passkeyPlatforms(env),
});

const originOf = (c: Context<AccountsApp>) => new URL(c.req.url).origin;

const auth = (c: Context<AccountsApp>) => createAuth(c.env, originOf(c));

/**
 * A page on another website can send a form here, though not call it JSON. Without this it could
 * sign a visitor in to an account that is not theirs.
 */
const jsonOnly = defineMiddleware<AccountsApp>(async (c, next) => {
  if (!/^application\/json\b/i.test(c.req.header('Content-Type') ?? ''))
    throw fail(400, 'Invalid request');
  await next();
});

/** Passes on a request with only what we checked, so nothing else the library takes gets in. */
const pass = (c: Context<AccountsApp>, body: object) => {
  const headers = new Headers(c.req.raw.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');

  return auth(c).handler(
    new Request(c.req.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
  );
};

/** For someone signed in. Only the session in the header counts, never a cookie beside it. */
const passSignedIn = (c: Context<AccountsApp>, body: object) =>
  auth(c).handler(
    new Request(c.req.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${bearer(c)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
  );

/**
 * The library's own endpoints, for its client in the app. It has more: only the ones listed
 * here can be reached, and only with the fields we check.
 */
export const signIn = new Hono<AccountsApp>().basePath(
  AUTH_PATH.replace('/v1', ''),
);

signIn.use(authLimit);

// The library's client reads `message`, as its own errors have.
signIn.onError((error, c) => {
  if (!(error instanceof HTTPException)) throw error;

  return c.json({ message: error.message }, error.status);
});

signIn.post(
  '/email-otp/send-verification-otp',
  jsonOnly,
  signInLimit,
  async (c) => {
    const { email } = await parseBody(c, StartSignIn);
    await sendSignInCode(c.env, originOf(c), email);

    return c.json({ success: true });
  },
);

signIn.post('/sign-in/email-otp', jsonOnly, async (c) =>
  pass(c, await parseBody(c, FinishSignIn)),
);

signIn.post('/sign-in/social', jsonOnly, async (c) =>
  pass(c, await parseBody(c, StartWithProvider)),
);

// Browsers come here, not the app: to go to a provider, and on the way back from it.
signIn.get('/expo-authorization-proxy', async (c) => {
  const to = c.req.query('authorizationURL') ?? '';
  const started = await startedInApp(c.env, to);
  if (!started) return c.redirect(`${PROBLEM_PATH}?error=state_mismatch`);

  // Anyone can pass on this link, so connecting to an account is confirmed first: see ./web.tsx.
  return started.connectTo
    ? c.redirect(`${CONNECT_PATH}?${new URLSearchParams({ to }).toString()}`)
    : openProvider(c.env, originOf(c), to);
});

/** Apple posts its answer, and the library then has the browser ask again with a GET. */
const answered = (request: Request, provider: string) => {
  if (provider !== 'apple')
    return Promise.resolve({ request, setCookie: null });

  return request.method === 'POST'
    ? holdAppleName(request)
    : Promise.resolve(withAppleName(request));
};

signIn.on(['GET', 'POST'], '/callback/:provider', async (c) => {
  const { request, setCookie } = await answered(
    c.req.raw,
    c.req.param('provider'),
  );
  const response = await auth(c).handler(request);
  const headers = new Headers(response.headers);
  // The app gets its session in the address. The browser it used must not stay signed in too.
  if (response.headers.get('Location')?.startsWith(APP_SCHEME))
    headers.delete('Set-Cookie');
  if (setCookie) headers.append('Set-Cookie', setCookie);

  return new Response(response.body, { status: response.status, headers });
});

/**
 * Whoever has the review code must not be able to make the account theirs, and so keep it after
 * the code changes.
 */
const notReviewer = defineMiddleware<AccountsApp>(async (c, next) => {
  if (c.var.user.reviewer)
    throw fail(403, 'The address for app review cannot change how it signs in');
  await next();
});

signIn.post('/link-social', signedIn, notReviewer, async (c) =>
  passSignedIn(c, await parseBody(c, StartWithProvider)),
);

signIn.post('/unlink-account', signedIn, async (c) => {
  const { accountId } = await parseBody(c, DisconnectProvider);
  const { user } = c.var;
  if (await disconnect(c.env, user, accountId)) return c.json({ status: true });
  const connections = await connectionsOf(c.env.DB, user.id);
  if (!connections.some(({ id }) => id === accountId))
    throw fail(404, 'Not connected');

  throw fail(409, 'Add another way to sign in first, or you could not get in');
});

signIn.post(
  '/email-otp/request-email-change',
  signedIn,
  notReviewer,
  signInLimit,
  async (c) => {
    const body = await parseBody(c, StartEmailChange);
    await requireCodeAllowance(c.env, body.newEmail);

    return passSignedIn(c, body);
  },
);

signIn.post('/email-otp/change-email', signedIn, notReviewer, async (c) =>
  passSignedIn(c, await parseBody(c, FinishEmailChange)),
);

// Passkeys. The library keeps each challenge in a signed cookie, between the two requests.

const passkeysSetUp = defineMiddleware<AccountsApp>(async (c, next) => {
  if (passkeyPlatforms(c.env).length === 0)
    throw fail(503, 'Passkeys are not set up yet');
  await next();
});

const CHALLENGE_COOKIE = /^(__Secure-)?better-auth\.better-auth-passkey=/;

const challengeOf = (c: Context<AccountsApp>) =>
  (c.req.header('Cookie') ?? '')
    .split(';')
    .map((each) => each.trim())
    .filter((each) => CHALLENGE_COOKIE.test(each))
    .join('; ');

// Nothing the caller sends goes along: a cookie with a session would change the answer.
signIn.get('/passkey/generate-authenticate-options', passkeysSetUp, (c) =>
  auth(c).handler(new Request(c.req.url.split('?')[0] ?? c.req.url)),
);

signIn.post(
  '/passkey/verify-authentication',
  passkeysSetUp,
  jsonOnly,
  async (c) => pass(c, await parseBody(c, FinishPasskeySignIn)),
);

/** Checked before asking the phone, and again before saving: challenges can be collected. */
const requirePasskeyRoom = async (env: Env, userId: string) => {
  if ((await passkeysOf(env.DB, userId)).length >= MAX_PASSKEYS)
    throw fail(409, 'Remove a passkey before adding another');
};

/** What the phone's own sheet calls this account. Never a placeholder address. */
const passkeyName = (email: string | null) => email ?? 'No Whining account';

signIn.get(
  '/passkey/generate-register-options',
  signedIn,
  passkeysSetUp,
  async (c) => {
    const { id, email, reviewer } = c.var.user;
    if (reviewer)
      throw fail(403, 'The address for app review cannot add a passkey');
    await requirePasskeyRoom(c.env, id);
    const url = new URL(c.req.url);
    const name = passkeyName(email);
    url.search = new URLSearchParams({ name }).toString();
    const response = await auth(c).handler(
      new Request(url, {
        headers: { authorization: `Bearer ${bearer(c)}` },
      }),
    );
    if (!response.ok) return response;
    const options = await response.json<{ user: object }>();

    // Some phones show this one instead, which the library fills with the account's id.
    return Response.json(
      { ...options, user: { ...options.user, displayName: name } },
      { headers: response.headers },
    );
  },
);

signIn.post(
  '/passkey/verify-registration',
  signedIn,
  passkeysSetUp,
  async (c) => {
    const body = await parseBody(c, NewPasskey);
    await requirePasskeyRoom(c.env, c.var.user.id);

    return auth(c).handler(
      new Request(c.req.url, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${bearer(c)}`,
          cookie: challengeOf(c),
          origin: new URL(c.req.url).origin,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    );
  },
);
