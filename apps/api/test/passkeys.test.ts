import type { Account, SignInOptions } from '@romp/shared';
import {
  createExecutionContext,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import worker from '../src';
import { type Ceremony, newPasskey } from './authenticator';
import { migrate, sessionFor } from './session';

import { MAX_PASSKEYS } from '../src/accounts/passkeys';
const HOST = 'api.test';
const ORIGIN = `https://${HOST}`;
const FINGERPRINT = Array.from({ length: 32 }, () => 'AB').join(':');
const ANDROID_ORIGIN = `android:apk-key-hash:${btoa('\xab'.repeat(32))
  .replaceAll('+', '-')
  .replaceAll('/', '_')
  .replaceAll('=', '')}`;
const SET_UP = {
  APPLE_TEAM_ID: 'TESTTEAM12',
  ANDROID_CERT_SHA256: FINGERPRINT,
};

type Options = {
  token?: string;
  body?: unknown;
  cookie?: string;
  env?: Partial<Env>;
};

const call = async (
  method: string,
  path: string,
  { token, body, cookie, env: changes }: Options = {},
) => {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': crypto.randomUUID(),
        // As the sign-in library's client in the app does.
        'expo-origin': 'romp://',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body === undefined ? null : JSON.stringify(body),
    }),
    { ...env, ...SET_UP, ...changes },
    ctx,
  );
  await waitOnExecutionContext(ctx);

  return response;
};

const cookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((each) => each.split(';')[0])
    .join('; ');

type Phone = Awaited<ReturnType<typeof newPasskey>>;

const challengeFrom = async (response: Response) => {
  expect(response.status).toBe(200);
  const options = await response.json<{ challenge: string }>();

  return { options, cookie: cookieOf(response) };
};

const register = async (
  phone: Phone,
  token: string,
  changes: Partial<Ceremony> = {},
) => {
  const { options, cookie } = await challengeFrom(
    await call('GET', '/v1/auth/passkey/generate-register-options', { token }),
  );

  return call('POST', '/v1/auth/passkey/verify-registration', {
    token,
    cookie,
    body: await phone.create({
      challenge: options.challenge,
      rpId: HOST,
      origin: ORIGIN,
      ...changes,
    }),
  });
};

const signIn = async (phone: Phone, changes: Partial<Ceremony> = {}) => {
  const { options, cookie } = await challengeFrom(
    await call('GET', '/v1/auth/passkey/generate-authenticate-options'),
  );
  const body = await phone.get({
    challenge: options.challenge,
    rpId: HOST,
    origin: ORIGIN,
    ...changes,
  });
  const answer = await call('POST', '/v1/auth/passkey/verify-authentication', {
    cookie,
    body,
  });

  return { answer, body, cookie };
};

const accountOf = async (token: string) =>
  (await call('GET', '/v1/account', { token })).json<Account>();

beforeAll(migrate);

describe('passkeys', () => {
  it('signs in to the account it was added to', async () => {
    const token = await sessionFor('pat@example.com');
    const phone = await newPasskey();
    expect((await register(phone, token)).status).toBe(200);

    const { answer } = await signIn(phone);
    expect(answer.status).toBe(200);
    const session = answer.headers.get('set-auth-token') ?? '';
    expect(session).not.toBe('');
    expect(answer.headers.get('set-cookie')).toContain('session_token=');
    expect(await accountOf(session)).toMatchObject({
      email: 'pat@example.com',
    });
    expect((await accountOf(session)).passkeys).toHaveLength(1);
  });

  it('takes the Android app, by its certificate', async () => {
    const token = await sessionFor('android@example.com');
    const phone = await newPasskey();
    const origin = ANDROID_ORIGIN;
    expect((await register(phone, token, { origin })).status).toBe(200);
    expect((await signIn(phone, { origin })).answer.status).toBe(200);
  });

  it('names the account on the phone by its address, never by an id', async () => {
    const token = await sessionFor('named@example.com');
    const { options } = await challengeFrom(
      await call('GET', '/v1/auth/passkey/generate-register-options', {
        token,
      }),
    );
    expect(options).toMatchObject({
      rp: { id: HOST },
      user: { name: 'named@example.com', displayName: 'named@example.com' },
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });
  });

  const WRONG = [
    ['another website', { origin: 'https://evil.example' }],
    ['another domain', { rpId: 'evil.example' }],
    ['a mere tap', { verified: false }],
  ] as const;

  it.each(WRONG)('is not added for %s', async (_, changes) => {
    const token = await sessionFor(`${crypto.randomUUID()}@example.com`);
    const answer = await register(await newPasskey(), token, changes);
    expect(answer.status).toBe(400);
  });

  it.each([
    ...WRONG,
    ['another challenge', { challenge: 'bm90LXRoZS1jaGFsbGVuZ2U' }],
  ] as const)('does not sign in for %s', async (_, changes) => {
    const token = await sessionFor(`${crypto.randomUUID()}@example.com`);
    const phone = await newPasskey();
    await register(phone, token);
    expect((await signIn(phone, changes)).answer.ok).toBe(false);
  });

  it('belongs to one account only', async () => {
    const phone = await newPasskey();
    const first = await sessionFor('first@example.com');
    const second = await sessionFor('second@example.com');
    expect((await register(phone, first)).status).toBe(200);
    expect((await register(phone, second)).ok).toBe(false);
    expect((await accountOf(second)).passkeys).toEqual([]);
  });

  it('takes each answer once', async () => {
    const token = await sessionFor('once@example.com');
    const phone = await newPasskey();
    await register(phone, token);
    const { answer, body, cookie } = await signIn(phone);
    expect(answer.status).toBe(200);
    const again = await call('POST', '/v1/auth/passkey/verify-authentication', {
      body,
      cookie,
    });
    expect(again.ok).toBe(false);
  });

  it('stops working once removed, and only its owner can remove it', async () => {
    const token = await sessionFor('lost@example.com');
    const phone = await newPasskey();
    await register(phone, token);
    const [passkey] = (await accountOf(token)).passkeys ?? [];
    const path = `/v1/account/passkeys/${passkey?.id ?? ''}`;

    const other = await sessionFor('other@example.com');
    expect((await call('DELETE', path, { token: other })).status).toBe(404);
    expect((await call('DELETE', path, { token })).status).toBe(204);
    expect((await signIn(phone)).answer.status).toBe(401);
  });

  it('goes with the account', async () => {
    const token = await sessionFor('leaving@example.com');
    const phone = await newPasskey();
    await register(phone, token);
    expect((await call('DELETE', '/v1/account', { token })).status).toBe(204);
    expect((await signIn(phone)).answer.status).toBe(401);
  });

  it('is not for the address app reviewers use, which is not offered one', async () => {
    const token = await sessionFor('review@example.com');
    const review = {
      REVIEW_EMAIL: 'review@example.com',
      REVIEW_CODE: '246810',
    };
    const response = await call(
      'GET',
      '/v1/auth/passkey/generate-register-options',
      { token, env: review },
    );
    expect(response.status).toBe(403);
    const account = await call('GET', '/v1/account', { token, env: review });
    expect(await account.json<Account>()).not.toHaveProperty('passkeys');
  });

  it('is offered only where the server is set up for it', async () => {
    const without = {
      APPLE_TEAM_ID: '',
      ANDROID_CERT_SHA256: 'not a fingerprint',
    };
    const options = await call('GET', '/v1/sign-in/options', { env: without });
    expect((await options.json<SignInOptions>()).passkeys).toEqual([]);
    const refused = await call(
      'GET',
      '/v1/auth/passkey/generate-authenticate-options',
      { env: without },
    );
    expect(refused.status).toBe(503);
    const files = await Promise.all(
      ['apple-app-site-association', 'assetlinks.json'].map((file) =>
        call('GET', `/.well-known/${file}`, { env: without }),
      ),
    );
    expect(files.map(({ status }) => status)).toEqual([404, 404]);
  });

  it('tells Apple and Google which app this domain belongs with', async () => {
    const options = await call('GET', '/v1/sign-in/options');
    expect((await options.json<SignInOptions>()).passkeys).toEqual([
      'ios',
      'android',
    ]);
    const apple = await call('GET', '/.well-known/apple-app-site-association');
    expect(apple.headers.get('content-type')).toContain('application/json');
    expect(await apple.json()).toEqual({
      webcredentials: { apps: ['TESTTEAM12.me.nowhining.navigator'] },
      applinks: {
        details: [
          {
            appIDs: ['TESTTEAM12.me.nowhining.navigator'],
            components: [
              { '/': '/get-map' },
              { '/': '/organizer/requests/*' },
              { '/': '/organizer/people/*' },
            ],
          },
        ],
      },
    });
    const google = await call('GET', '/.well-known/assetlinks.json');
    expect(await google.json()).toMatchObject([
      {
        relation: [
          'delegate_permission/common.handle_all_urls',
          'delegate_permission/common.get_login_creds',
        ],
        target: {
          package_name: 'me.nowhining.navigator',
          sha256_cert_fingerprints: [FINGERPRINT],
        },
      },
    ]);
  });

  it('keeps to its limit when challenges were collected first', async () => {
    const token = await sessionFor('collector@example.com');
    const pending = await Promise.all(
      Array.from({ length: MAX_PASSKEYS + 1 }, async () => ({
        phone: await newPasskey(),
        ...(await challengeFrom(
          await call('GET', '/v1/auth/passkey/generate-register-options', {
            token,
          }),
        )),
      })),
    );
    const statuses = await pending.reduce(
      async (done, { phone, options, cookie }) => {
        const earlier = await done;
        const { status } = await call(
          'POST',
          '/v1/auth/passkey/verify-registration',
          {
            token,
            cookie,
            body: await phone.create({
              challenge: options.challenge,
              rpId: HOST,
              origin: ORIGIN,
            }),
          },
        );

        return [...earlier, status];
      },
      Promise.resolve<number[]>([]),
    );
    expect(statuses.at(-1)).toBe(409);
    expect((await accountOf(token)).passkeys).toHaveLength(MAX_PASSKEYS);
  });

  it.each([
    'link-social',
    'email-otp/request-email-change',
    'email-otp/change-email',
  ])('does not let the reviewer address use %s', async (path) => {
    const token = await sessionFor('review@example.com');
    const response = await call('POST', `/v1/auth/${path}`, {
      token,
      body: {},
      env: { REVIEW_EMAIL: 'review@example.com', REVIEW_CODE: '246810' },
    });
    expect(response.status).toBe(403);
  });
});
