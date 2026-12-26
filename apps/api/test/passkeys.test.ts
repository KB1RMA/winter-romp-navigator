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

  it('refuses another website, another domain and a mere tap', async () => {
    const token = await sessionFor('careful@example.com');
    const phone = await newPasskey();
    for (const changes of [
      { origin: 'https://evil.example' },
      { rpId: 'evil.example' },
      { verified: false },
    ])
      expect((await register(phone, token, changes)).status).toBe(400);

    expect((await register(phone, token)).status).toBe(200);
    for (const changes of [
      { origin: 'https://evil.example' },
      { rpId: 'evil.example' },
      { verified: false },
      { challenge: 'bm90LXRoZS1jaGFsbGVuZ2U' },
    ])
      expect((await signIn(phone, changes)).answer.ok).toBe(false);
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

  it('is not for the address app reviewers use', async () => {
    const token = await sessionFor('review@example.com');
    const response = await call(
      'GET',
      '/v1/auth/passkey/generate-register-options',
      {
        token,
        env: { REVIEW_EMAIL: 'review@example.com', REVIEW_CODE: '246810' },
      },
    );
    expect(response.status).toBe(403);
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
    for (const file of ['apple-app-site-association', 'assetlinks.json'])
      expect(
        (await call('GET', `/.well-known/${file}`, { env: without })).status,
      ).toBe(404);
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
      webcredentials: { apps: ['TESTTEAM12.me.winterromp.navigator'] },
    });
    const google = await call('GET', '/.well-known/assetlinks.json');
    expect(await google.json()).toMatchObject([
      {
        target: {
          package_name: 'me.winterromp.navigator',
          sha256_cert_fingerprints: [FINGERPRINT],
        },
      },
    ]);
  });
});
