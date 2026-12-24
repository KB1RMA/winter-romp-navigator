import {
  DisconnectProvider,
  FinishEmailChange,
  FinishSignIn,
  type SignInOptions,
  StartEmailChange,
  StartSignIn,
  StartWithProvider,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { AUTH_PATH, createAuth } from './auth';
import { requireCodeAllowance, sendSignInCode } from './codes';
import { emailSender } from './email';
import {
  type AccountsApp,
  authLimit,
  bearer,
  fail,
  parseBody,
  signedIn,
  signInLimit,
} from './http';
import { availableProviders } from './providers';
import { connectionsOf } from './sessions';

export const signInOptions = (env: Env): SignInOptions => ({
  email: emailSender(env) !== null,
  providers: availableProviders(env),
});

const originOf = (c: Context<AccountsApp>) => new URL(c.req.url).origin;

const auth = (c: Context<AccountsApp>) => createAuth(c.env, originOf(c));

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

signIn.post('/email-otp/send-verification-otp', signInLimit, async (c) => {
  const { email } = await parseBody(c, StartSignIn);
  await sendSignInCode(c.env, originOf(c), email);

  return c.json({ success: true });
});

signIn.post('/sign-in/email-otp', async (c) =>
  pass(c, await parseBody(c, FinishSignIn)),
);

signIn.post('/sign-in/social', async (c) =>
  pass(c, await parseBody(c, StartWithProvider)),
);

// Browsers come here, not the app: to go to a provider, and on the way back from it.
signIn.get('/expo-authorization-proxy', (c) => auth(c).handler(c.req.raw));
signIn.on(['GET', 'POST'], '/callback/:provider', (c) =>
  auth(c).handler(c.req.raw),
);

signIn.post('/link-social', signedIn, async (c) =>
  passSignedIn(c, await parseBody(c, StartWithProvider)),
);

signIn.post('/unlink-account', signedIn, async (c) => {
  const body = await parseBody(c, DisconnectProvider);
  const { id, email } = c.var.user;
  if (!email && (await connectionsOf(c.env.DB, id)).length < 2)
    throw fail(409, 'Add an email address first, or you could not sign in');

  return passSignedIn(c, body);
});

signIn.post(
  '/email-otp/request-email-change',
  signedIn,
  signInLimit,
  async (c) => {
    const body = await parseBody(c, StartEmailChange);
    await requireCodeAllowance(c.env, body.newEmail);

    return passSignedIn(c, body);
  },
);

signIn.post('/email-otp/change-email', signedIn, async (c) =>
  passSignedIn(c, await parseBody(c, FinishEmailChange)),
);
