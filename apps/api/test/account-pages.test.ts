import {
  createExecutionContext,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src';
import { eventYear } from '../src/accounts/event-year';
import { safeReturn } from '../src/accounts/return-to';
import { migrate } from './session';

const ORIGIN = 'https://api.test';
const sendEmail = vi.fn<(email: { subject: string }) => Promise<unknown>>();

const open = async (
  path: string,
  { form, headers = {} }: { form?: object; headers?: object } = {},
) => {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`${ORIGIN}${path}`, {
      method: form ? 'POST' : 'GET',
      headers: { Origin: ORIGIN, ...headers },
      body: form ? new URLSearchParams({ ...form }) : null,
      redirect: 'manual',
    }),
    {
      ...env,
      EMAIL: { send: sendEmail },
      EMAIL_FROM: 'codes@example.com',
      GOOGLE_CLIENT_ID: 'google-client',
      GOOGLE_CLIENT_SECRET: 'google-secret',
      GUESS_LIMIT: { limit: () => Promise.resolve({ success: true }) },
      SIGN_IN_LIMIT: { limit: () => Promise.resolve({ success: true }) },
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);

  return response;
};

const PROFILE = {
  name: 'Pat Lee',
  attending: 'registered',
  registeredAs: 'Patricia Lee',
  kind: 'land-rover',
  model: 'Defender 90',
  year: '1994',
  color: 'white',
  message: 'From Bangor <3',
};

/** As the map's website passes a request on. */
const FROM_MAP = { 'X-Romp-Map': '1' };

const signIn = async () => {
  await open('/account/code', { form: { email: 'pat@example.com' } });
  const code = /\d{6}/.exec(sendEmail.mock.calls.at(-1)![0].subject)![0];
  const response = await open('/account/verify', {
    form: { email: 'pat@example.com', code },
  });
  const [cookie] = response.headers.getSetCookie();

  return { response, cookie: cookie! };
};

beforeAll(migrate);
beforeEach(async () => {
  await env.DB.batch(
    ['"user"', 'sent_codes', 'role_members'].map((table) =>
      env.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
  sendEmail.mockReset().mockResolvedValue({});
});

describe('the account page', () => {
  it('signs in with an emailed code, and out again', async () => {
    const { response, cookie } = await signIn();
    expect(response.status).toBe(303);
    expect(cookie).toMatch(/HttpOnly; Secure; SameSite=Lax/);

    const headers = { Cookie: cookie.split(';')[0]! };
    expect(await (await open('/account', { headers })).text()).toContain(
      'pat@example.com',
    );
    await open('/account/sign-out', { form: {}, headers });
    expect(await (await open('/account', { headers })).text()).not.toContain(
      'pat@example.com',
    );
  });

  it('keeps someone signed in for as long as they come back', async () => {
    const { cookie } = await signIn();
    const headers = { Cookie: cookie.split(';')[0]! };
    expect(
      (await open('/account', { headers })).headers.getSetCookie(),
    ).toEqual([]);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * 86_400_000 });
    const [renewed] = (
      await open('/account', { headers })
    ).headers.getSetCookie();
    vi.useRealTimers();
    expect(renewed).toMatch(/session_token=.*Max-Age=15552000/);
  });

  it('deletes an account, as Google Play asks for', async () => {
    const { cookie } = await signIn();
    const headers = { Cookie: cookie.split(';')[0]! };
    const deleted = await open('/account/delete', { form: {}, headers });
    expect(await deleted.text()).toContain('Your account is deleted');
    expect(
      await env.DB.prepare('SELECT COUNT(*) AS n FROM "user"').first('n'),
    ).toBe(0);
  });

  it('ignores forms on other websites', async () => {
    const { cookie } = await signIn();
    const headers = {
      Cookie: cookie.split(';')[0]!,
      Origin: 'https://evil.example',
    };
    const paths = ['code', 'verify', 'request', 'sign-out', 'delete'];
    const statuses = await Promise.all(
      paths.map(
        async (path) =>
          (await open(`/account/${path}`, { form: {}, headers })).status,
      ),
    );
    expect(statuses).toEqual([403, 403, 403, 403, 403]);
    expect(
      await env.DB.prepare('SELECT COUNT(*) AS n FROM "user"').first('n'),
    ).toBe(1);
  });

  it('explains a wrong code without losing the address', async () => {
    const response = await open('/account/verify', {
      form: { email: 'pat@example.com', code: '000000' },
    });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('value="pat@example.com"');
  });

  it('goes straight to a provider, and only one that is set up', async () => {
    const list = await (await open('/account')).text();
    expect(list).toContain('href="/account/provider/google"');
    expect(list).not.toContain('/account/provider/apple');

    const google = await open('/account/provider/google');
    expect(google.status).toBe(303);
    expect(google.headers.get('Location')).toContain(
      'https://accounts.google.com/',
    );
    expect(google.headers.getSetCookie().join()).toContain('state=');
    const apple = await open('/account/provider/apple');
    expect(apple.headers.get('Location')).toBe('/account');
  });

  it('starts no sign-in for a link on another website', async () => {
    const response = await open('/account/provider/google', {
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(response.headers.get('Location')).toBe('/account');
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('asks a newcomer who they are, then shows what they sent', async () => {
    const headers = { Cookie: (await signIn()).cookie.split(';')[0]! };
    const before = await (await open('/account', { headers })).text();
    expect(before).toContain('Ask for access');
    expect(before).not.toContain('Waiting for approval');

    const sent = await open('/account/request', { form: PROFILE, headers });
    expect([sent.status, sent.headers.get('Location')]).toEqual([
      303,
      '/account',
    ]);
    const after = await (await open('/account', { headers })).text();
    expect(after).toContain('Waiting for approval');
    expect(after).toContain('Registered as Patricia Lee');
    expect(after).toContain('1994 Defender 90, white');
    expect(after).toContain('From Bangor &lt;3');
  });

  it('sends nothing that is incomplete, and keeps what was typed', async () => {
    const headers = { Cookie: (await signIn()).cookie.split(';')[0]! };
    const response = await open('/account/request', {
      form: { ...PROFILE, year: '94', message: ' ' },
      headers,
    });
    const text = await response.text();
    expect(response.status).toBe(400);
    expect(text).toMatch(/role="alert">Check your vehicle’s year.*know you\./);
    expect(text).toContain('value="Patricia Lee"');
    expect(
      await env.DB.prepare('SELECT COUNT(*) AS n FROM join_requests').first(
        'n',
      ),
    ).toBe(0);
  });

  it('asks a passenger for no vehicle', async () => {
    const headers = { Cookie: (await signIn()).cookie.split(';')[0]! };
    const form = {
      ...PROFILE,
      attending: 'passenger',
      model: '',
      year: '',
      color: '',
    };
    const sent = await open('/account/request', { form, headers });
    expect(sent.status).toBe(303);
  });

  it('takes someone let in back to where they were going, once', async () => {
    const started = await open('/account?to=/admin/people?a=1', {
      headers: FROM_MAP,
    });
    const back = started.headers.getSetCookie()[0]!.split(';')[0]!;
    const session = (await signIn()).cookie.split(';')[0]!;
    const headers = { ...FROM_MAP, Cookie: `${session}; ${back}` };
    // Not let in yet, so they stay with the form.
    expect((await open('/account', { headers })).status).toBe(200);

    await env.DB.prepare(
      "INSERT INTO role_members (email, role_id, added_at) VALUES ('pat@example.com', 'admin', 0)",
    ).run();
    const response = await open('/account', { headers });
    expect(response.headers.get('Location')).toBe(`${ORIGIN}/admin/people?a=1`);
    expect(response.headers.getSetCookie().join()).toMatch(
      /romp-return-to=;.*Max-Age=0/,
    );
  });

  it('never leads to another website or back to itself', async () => {
    const links = [
      'https://evil.example/',
      '//evil.example/',
      '/\\evil.example/',
      '/account',
      '/x/../account/delete',
      '/v1/auth/x',
    ];
    const kept = await Promise.all(
      links.map(async (to) =>
        (
          await open(`/account?${new URLSearchParams({ to }).toString()}`, {
            headers: FROM_MAP,
          })
        ).headers.getSetCookie(),
      ),
    );
    expect(kept).toEqual(links.map(() => []));
    expect(safeReturn('/.//evil.example', ORIGIN)).toBe(
      `${ORIGIN}//evil.example`,
    );
  });

  it('shows administrators how many are waiting', async () => {
    await env.DB.prepare(
      `INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
       VALUES ('sam', '', 'sam@example.com', 1, '2026-12-01', '2026-12-01')`,
    ).run();
    await env.DB.prepare(
      "INSERT INTO join_requests (user_id, year, name, message, created_at) VALUES ('sam', ?, 'Sam', 'Hi', 0)",
    )
      .bind(eventYear())
      .run();
    await env.DB.prepare(
      "INSERT INTO role_members (email, role_id, added_at) VALUES ('pat@example.com', 'admin', 0)",
    ).run();
    const headers = {
      ...FROM_MAP,
      Cookie: (await signIn()).cookie.split(';')[0]!,
    };
    const text = await (await open('/account', { headers })).text();
    expect(text).toContain('href="/admin/people">Moderation: 1 waiting');
    expect(text).not.toContain('sam@example.com');
  });

  it('runs no scripts and repeats nothing from a link', async () => {
    const response = await open(
      '/account/problem?error=<script>x</script>&error_description=Call+this+number',
    );
    const text = await response.text();
    expect(text).not.toContain('<script');
    expect(text).not.toContain('Call this number');
    expect(response.headers.get('Content-Security-Policy')).toContain(
      "default-src 'none'",
    );
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
});
