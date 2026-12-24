import type { Provider } from '@romp/shared';
import { type Account } from '@romp/shared';
import {
  createExecutionContext,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  AUTHORIZE_URLS,
  type Claims,
  codeFor,
  fakeProviders,
} from '../e2e/providers';
import worker from '../src';
import { googleVouches } from '../src/accounts/providers';
import { migrate, sessionFor } from './session';

const ORIGIN = 'https://api.test';
const PROVIDERS = {
  GOOGLE_CLIENT_ID: 'google-client',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  FACEBOOK_APP_ID: 'facebook-app',
  FACEBOOK_APP_SECRET: 'facebook-secret',
  APPLE_SERVICE_ID: 'me.winterromp.sign-in',
  APPLE_TEAM_ID: 'TESTTEAM12',
  APPLE_KEY_ID: 'TESTKEY123',
  APPLE_KEY: (env as unknown as { TEST_SIGN_IN_KEY: string }).TEST_SIGN_IN_KEY,
};
const GOOGLE: Claims = {
  sub: 'google-1',
  email: 'pat@gmail.com',
  email_verified: true,
};
const APPLE: Claims = {
  sub: 'apple-1',
  email: 'relay@privaterelay.appleid.com',
  email_verified: 'true',
};
const FACEBOOK: Claims = { sub: '1234567', email: 'pat@gmail.com' };

const toProviders = vi.fn<(request: Request) => void>();

const fetchWorker = async (request: Request, changes: Partial<Env> = {}) => {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    request,
    {
      ...env,
      ...PROVIDERS,
      GUESS_LIMIT: { limit: () => Promise.resolve({ success: true }) },
      ...changes,
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);

  return response;
};

const call = (
  method: string,
  path: string,
  { body, token }: { body?: unknown; token?: string } = {},
) =>
  fetchWorker(
    new Request(`${ORIGIN}/v1${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: body === undefined ? null : JSON.stringify(body),
    }),
  );

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

/** Everything between the app asking and the browser coming back to it. */
const through = async (
  provider: Provider,
  claims: Claims,
  {
    token,
    cookies,
    code,
  }: { token?: string; cookies?: string; code?: string } = {},
) => {
  const started = await call(
    'POST',
    token ? '/auth/link-social' : '/auth/sign-in/social',
    {
      ...(token ? { token } : {}),
      body: { provider, callbackURL: 'romp:///account' },
    },
  );
  const { url } = await started.json<{ url: string }>();
  // The app's browser starts at our server, which gives it a cookie to come back with.
  const proxy = await fetchWorker(
    new Request(
      `${ORIGIN}/v1/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL: url }).toString()}`,
    ),
  );
  const state = new URL(url).searchParams.get('state') ?? '';
  const answer = new URLSearchParams({
    code: code ?? codeFor(url, claims),
    state,
  });
  const headers = { Cookie: cookies ?? cookiesOf(proxy) };
  const callback = `${ORIGIN}/v1/auth/callback/${provider}`;
  // Apple posts its answer from its own page, where our cookie does not go along.
  const returned =
    provider === 'apple'
      ? await fetchWorker(
          new Request(callback, {
            method: 'POST',
            headers: { Origin: 'https://appleid.apple.com' },
            body: answer,
          }),
        )
      : null;
  const response = await fetchWorker(
    new Request(
      returned?.headers.get('location') ?? `${callback}?${answer.toString()}`,
      { headers },
    ),
  );

  return { url: new URL(url), to: response.headers.get('location') ?? '' };
};

const sessionIn = (to: string) =>
  /session_token=([^;]+)/.exec(
    new URL(to).searchParams.get('cookie') ?? '',
  )?.[1] ?? '';

const signIn = async (provider: Provider, claims: Claims) =>
  sessionIn((await through(provider, claims)).to);

const accountOf = async (token: string) =>
  (await call('GET', '/account', { token })).json<Account>();

const rows = async (table: string) =>
  (await env.DB.prepare(`SELECT * FROM "${table}"`).all()).results;

beforeAll(migrate);
beforeEach(async () => {
  await env.DB.batch(
    ['"user"', '"verification"', 'sent_codes', 'administrators'].map((table) =>
      env.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
  const answer = fakeProviders(toProviders);
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const response = await answer(new Request(input, init));
    if (!response) throw new Error('Tests never reach the internet');

    return response;
  });
  // The library logs each refusal, which these tests cause on purpose.
  vi.spyOn(console, 'error').mockReturnValue();
  vi.spyOn(console, 'warn').mockReturnValue();
});
afterEach(() => {
  vi.restoreAllMocks();
  toProviders.mockReset();
});

describe('signing in with a provider', () => {
  it('is offered only for those that are set up', async () => {
    const options = async (changes: Partial<Env> = {}) =>
      (
        await fetchWorker(new Request(`${ORIGIN}/v1/sign-in/options`), changes)
      ).json();
    expect(await options()).toEqual({
      email: false,
      providers: ['apple', 'google', 'facebook'],
    });
    expect(
      await options({
        APPLE_KEY: '',
        FACEBOOK_APP_SECRET: '',
        LOG_EMAILS: 'true',
      }),
    ).toEqual({ email: true, providers: ['google'] });
  });

  it('asks each one for no more than it needs', async () => {
    const [apple, google, facebook] = [
      await through('apple', APPLE),
      await through('google', GOOGLE),
      await through('facebook', FACEBOOK),
    ];
    const asked = [apple, google, facebook].map(({ url }) => [
      `${url.origin}${url.pathname}`,
      url.searchParams.get('scope'),
    ]);
    expect(asked).toEqual([
      [AUTHORIZE_URLS.apple, 'email'],
      [AUTHORIZE_URLS.google, 'openid email'],
      [AUTHORIZE_URLS.facebook, 'public_profile'],
    ]);
  });

  it.each([
    ['apple', APPLE, APPLE.email],
    ['google', GOOGLE, GOOGLE.email],
    ['facebook', FACEBOOK, null],
  ] as const)(
    'makes one account with %s, however often they come back',
    async (provider, claims, email) => {
      const token = await signIn(provider, claims);
      const account = await accountOf(token);
      expect(account).toMatchObject({ email, connections: [{ provider }] });
      expect(JSON.stringify(account)).not.toContain('.invalid');

      await signIn(provider, claims);
      expect(await rows('user')).toHaveLength(1);
      expect(await rows('session')).toHaveLength(2);
    },
  );

  it('sends the app back to itself, and nowhere else', async () => {
    const { to } = await through('google', GOOGLE);
    expect(to).toMatch(/^romp:\/\/\/account\?cookie=/);
    const elsewhere = await Promise.all(
      ['https://evil.example/', 'evil://account', '//evil.example'].map(
        (callbackURL) =>
          call('POST', '/auth/sign-in/social', {
            body: { provider: 'google', callbackURL },
          }),
      ),
    );
    expect(elsewhere.map(({ status }) => status)).toEqual([403, 403, 403]);
  });

  it('keeps nothing they did not need to tell us', async () => {
    await signIn('google', { ...GOOGLE, name: 'Pat Lee' } as Claims);
    await signIn('apple', APPLE);
    await signIn('facebook', FACEBOOK);
    expect(await rows('user')).toEqual(
      Array.from(
        { length: 3 },
        () => expect.objectContaining({ name: '', image: null }) as unknown,
      ),
    );
    const accounts = await rows('account');
    accounts.forEach((account) => {
      expect(account).toMatchObject({
        accessToken: null,
        idToken: null,
        password: null,
      });
    });
    // Apple's is needed to disconnect it later, and is no use without our secret.
    const refresh = new Map(
      accounts.map(({ providerId, refreshToken }) => [
        providerId,
        refreshToken,
      ]),
    );
    expect(refresh.get('google')).toBeNull();
    expect(refresh.get('facebook')).toBeNull();
    expect(refresh.get('apple')).toBeTypeOf('string');
    expect(refresh.get('apple')).not.toContain('apple-refresh');
  });

  it('refuses an answer nobody asked for, or that another browser brings', async () => {
    const refused = async (to: Promise<{ to: string }>) => {
      expect((await to).to).toMatch(
        /^https:\/\/api\.test\/account\/problem\?error=state/,
      );
    };

    await refused(through('google', GOOGLE, { cookies: '' }));
    await refused(
      through('google', GOOGLE, {
        cookies: '__Secure-better-auth.state=made-up',
      }),
    );
    expect(await rows('session')).toEqual([]);
  });

  it.each([
    ['apple', APPLE],
    ['google', GOOGLE],
  ] as const)(
    'refuses a code from someone else’s sign-in with %s',
    async (provider, claims) => {
      const theirs = await through(provider, claims);
      const mine = await through(provider, claims, {
        code: codeFor(theirs.url.href, claims),
      });
      expect(mine.to).toContain('/account/problem?error=');
      expect(await rows('session')).toHaveLength(1);
    },
  );

  it('does not take a token directly, or anything else the library would', async () => {
    const direct = await call('POST', '/auth/sign-in/social', {
      body: {
        provider: 'google',
        callbackURL: '/account',
        idToken: { token: 'made.up.token' },
        scopes: ['https://www.googleapis.com/auth/drive'],
      },
    });
    const { url } = await direct.json<{ url: string }>();
    expect(new URL(url).searchParams.get('scope')).toBe('openid email');

    const closed = await Promise.all(
      [
        ['GET', '/auth/get-session'],
        ['GET', '/auth/ok'],
        ['POST', '/auth/sign-up/email'],
        ['POST', '/auth/sign-in/email'],
        ['POST', '/auth/update-user'],
        ['POST', '/auth/email-otp/check-verification-otp'],
        ['POST', '/auth/get-access-token'],
      ].map(([method, path]) => call(method!, path!)),
    );
    expect(new Set(closed.map(({ status }) => status))).toEqual(new Set([404]));
  });
});

describe('addresses from providers', () => {
  it('count from Google only when Google can know', () => {
    const vouches = [
      { email: 'pat@gmail.com', email_verified: true },
      { email: 'pat@gmail.com', email_verified: 'true' },
      { email: 'pat@club.example', email_verified: true, hd: 'club.example' },
      { email: 'pat@example.com', email_verified: true },
      { email: 'pat@gmail.com', email_verified: false },
      { email: 'pat@gmail.com.example', email_verified: true },
      {},
    ].map(googleVouches);
    expect(vouches).toEqual([true, true, true, false, false, false, false]);
  });

  it('that are proven lead to the account that already has them', async () => {
    const byEmail = await sessionFor('pat@gmail.com');
    await signIn('google', GOOGLE);
    expect(await rows('user')).toHaveLength(1);
    expect((await accountOf(byEmail)).connections).toHaveLength(1);
  });

  it('that are not proven never do, nor make anyone an administrator', async () => {
    await env.DB.prepare(
      "INSERT INTO administrators (email, added_at) VALUES ('boss@example.com', 0)",
    ).run();
    await sessionFor('boss@example.com');
    const claims = {
      sub: 'x',
      email: 'boss@example.com',
      email_verified: true,
    };
    const tokens = [
      await signIn('google', claims),
      await signIn('facebook', claims),
      await signIn('apple', { ...claims, email_verified: false }),
    ];
    const accounts = await Promise.all(tokens.map(accountOf));
    accounts.forEach((account) => {
      expect(account).toMatchObject({ email: null, administrator: false });
    });
    expect(await rows('user')).toHaveLength(4);
  });
});

describe('connecting and disconnecting', () => {
  it('adds more ways into the same account', async () => {
    const token = await sessionFor('pat@example.com');
    const linked = [
      await through('google', GOOGLE, { token }),
      await through('apple', APPLE, { token }),
      await through('facebook', FACEBOOK, { token }),
    ];
    linked.forEach(({ to }) => {
      expect(to).toMatch(/^romp:\/\/\/account/);
    });
    const account = await accountOf(token);
    expect(account.email).toBe('pat@example.com');
    expect(account.connections.map(({ provider }) => provider)).toEqual([
      'google',
      'apple',
      'facebook',
    ]);
    expect((await accountOf(await signIn('facebook', FACEBOOK))).email).toBe(
      'pat@example.com',
    );
  });

  it('does not take a sign-in away from someone else', async () => {
    const first = await signIn('google', GOOGLE);
    const { to } = await through('google', GOOGLE, {
      token: await sessionFor('other@example.com'),
    });
    expect(to).toContain('error=account_already_linked_to_different_user');
    expect((await accountOf(first)).connections).toHaveLength(1);
  });

  it('never removes the only way in', async () => {
    const token = await signIn('facebook', FACEBOOK);

    const disconnect = async (provider: Provider) => {
      const { connections } = await accountOf(token);
      const { id } = connections.find((one) => one.provider === provider)!;

      return call('POST', '/auth/unlink-account', {
        token,
        body: { accountId: id },
      });
    };

    expect((await disconnect('facebook')).status).toBe(409);
    await through('apple', APPLE, { token });
    expect((await disconnect('facebook')).status).toBe(200);
    expect((await disconnect('apple')).status).toBe(409);
  });

  it('cannot disconnect anything from someone else’s account', async () => {
    const theirs = await signIn('google', GOOGLE);
    const [connection] = (await accountOf(theirs)).connections;
    const refused = await call('POST', '/auth/unlink-account', {
      token: await sessionFor('other@example.com'),
      body: { accountId: connection!.id },
    });
    expect(refused.status).toBe(400);
    expect((await accountOf(theirs)).connections).toHaveLength(1);
  });
});

describe('deleting an account', () => {
  const requested = () =>
    toProviders.mock.calls.map(
      ([{ method, url }]) => `${method} ${url.split('?')[0]}`,
    );

  it('tells Apple and Facebook, and leaves nothing behind', async () => {
    const token = await signIn('apple', APPLE);
    await through('facebook', FACEBOOK, { token });
    toProviders.mockClear();
    expect((await call('DELETE', '/account', { token })).status).toBe(204);

    expect(requested().sort()).toEqual([
      'DELETE https://graph.facebook.com/v24.0/1234567/permissions',
      'POST https://appleid.apple.com/auth/revoke',
    ]);
    const [apple] = toProviders.mock.calls.find(([{ url }]) =>
      url.endsWith('/revoke'),
    )!;
    const form = new URLSearchParams(await apple.text());
    expect(form.get('token')).toBe('apple-refresh');
    expect(form.get('client_id')).toBe(PROVIDERS.APPLE_SERVICE_ID);
    expect(form.get('client_secret')?.split('.')).toHaveLength(3);
    const left = await Promise.all(['user', 'session', 'account'].map(rows));
    expect(left).toEqual([[], [], []]);
  });

  it('still happens when a provider cannot be reached', async () => {
    const token = await signIn('apple', APPLE);
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('No connection'));
    expect((await call('DELETE', '/account', { token })).status).toBe(204);
    expect(await rows('user')).toEqual([]);
  });
});
