import type {
  Access,
  Account,
  Administrator,
  ImportSummary,
  JoinTicket,
  Membership,
  PendingUser,
  RegistrationDetails,
} from '@romp/shared';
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
import worker, { root } from '../src';
import { purge } from '../src/accounts';
import { eventYear } from '../src/accounts/event-year';
import type { PushJob } from '../src/push';
import { migrate } from './session';

const KEY = 'test-organizer';
const YEAR = eventYear();
const DAY_MS = 24 * 60 * 60_000;

type Sent = { to: string; subject: string; text: string };

// Stand in for Cloudflare Email Service, the push queue and the per-network limit.
const sendEmail = vi.fn<(email: Sent) => Promise<unknown>>();
const queue = vi.fn<(job: PushJob) => Promise<unknown>>();
const limit = vi.fn<() => Promise<{ success: boolean }>>();

const testEnv = () =>
  ({
    ...env,
    EMAIL: { send: sendEmail },
    EMAIL_FROM: 'codes@example.com',
    PUSH_QUEUE: { send: queue },
    SIGN_IN_LIMIT: { limit },
    GUESS_LIMIT: { limit },
  }) as unknown as Env;

const call = async (
  method: string,
  path: string,
  options: { body?: unknown; token?: string; env?: Partial<Env> } = {},
) => {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? null : JSON.stringify(options.body),
    }),
    { ...testEnv(), ...options.env },
    ctx,
  );
  await waitOnExecutionContext(ctx);

  return response;
};

const lastCode = () =>
  /\d{6}/.exec(sendEmail.mock.calls.at(-1)?.[0].subject ?? '')?.[0] ?? '';

const ask = (email: string, options: { env?: Partial<Env> } = {}) =>
  call('POST', '/auth/email-otp/send-verification-otp', {
    ...options,
    body: { email, type: 'sign-in' },
  });

const askForCode = async (email: string) => {
  await ask(email);

  return { email, otp: lastCode() };
};

const verify = (body: { email: string; otp: string }) =>
  call('POST', '/auth/sign-in/email-otp', { body });

const signIn = async (email: string) => {
  const response = await verify(await askForCode(email));
  const token = response.headers.get('set-auth-token') ?? '';

  return { token, account: await accountOf(token) };
};

const signInAdministrator = async (email = 'admin@example.com') => {
  await call('POST', '/admin/administrators', { token: KEY, body: { email } });

  return (await signIn(email)).token;
};

const accountOf = async (token: string) =>
  (await call('GET', '/account', { token })).json<Account>();

const entry = (entryId: string, email: string, changes = {}) => ({
  entryId,
  email,
  name: 'Pat Lee',
  vehicle: '1995 Discovery Green',
  partySize: 3,
  ...changes,
});

const importEntries = async (token: string, entries: unknown[], options = {}) =>
  call('POST', '/admin/registrations/import', {
    token,
    body: { year: YEAR, entries, ...options },
  });

const registrations = async (token: string) =>
  (await call('GET', '/admin/registrations', { token })).json<
    RegistrationDetails[]
  >();

const requests = async (token: string) =>
  (await call('GET', '/admin/access-requests', { token })).json<
    PendingUser[]
  >();

const setAccess = (mode: string) =>
  call('PUT', '/admin/access', { token: KEY, body: { mode } });

const count = async (table: string) =>
  env.DB.prepare(`SELECT COUNT(*) AS count FROM ${table}`).first<number>(
    'count',
  );

beforeAll(migrate);
beforeEach(async () => {
  await env.DB.batch(
    [
      '"user"',
      '"verification"',
      'sent_codes',
      'registrations',
      'administrators',
      'role_members',
      'devices',
    ].map((table) => env.DB.prepare(`DELETE FROM ${table}`)),
  );
  sendEmail.mockReset().mockResolvedValue({});
  queue.mockReset().mockResolvedValue({});
  limit.mockReset().mockResolvedValue({ success: true });
  await setAccess('open');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('signing in by email', () => {
  it('trades an emailed code for a session, whatever the case of the address', async () => {
    const { token, account } = await signIn(' Pat@Example.com ');
    expect(account).toEqual({
      email: 'pat@example.com',
      connections: [],
      passkeys: [],
      administrator: false,
      roles: [],
      permissions: [],
      year: YEAR,
      registrations: [],
      request: null,
      access: { mode: 'open', allowed: true },
    });
    expect(await accountOf(token)).toEqual(account);

    await signIn('pat@example.com');
    expect(await count('"user"')).toBe(1);
  });

  it('accepts a code once, even when used twice at the same moment', async () => {
    const answer = await askForCode('pat@example.com');
    const statuses = await Promise.all(
      [verify(answer), verify(answer)].map(async (sent) => (await sent).status),
    );
    expect(statuses.sort()).toEqual([200, 400]);
    expect((await verify(answer)).status).toBe(400);
  });

  it('refuses a code after 10 minutes', async () => {
    const answer = await askForCode('pat@example.com');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10 * 60_000 + 1 });
    expect((await verify(answer)).status).toBe(400);
  });

  it('refuses the right code after five wrong ones', async () => {
    const { email, otp } = await askForCode('pat@example.com');
    const wrong = otp === '000000' ? '111111' : '000000';
    const guess = async (left: number): Promise<number[]> =>
      left === 0
        ? []
        : [
            (await verify({ email, otp: wrong })).status,
            ...(await guess(left - 1)),
          ];
    expect(await guess(5)).toEqual([400, 400, 400, 400, 400]);
    expect((await verify({ email, otp })).status).toBe(403);
  });

  it('limits codes per address and requests per network', async () => {
    const status = async (email: string) => (await ask(email)).status;
    const statuses = await Promise.all(
      Array.from({ length: 6 }, () => status('pat@example.com')),
    );
    expect(statuses.sort()).toEqual([200, 200, 200, 200, 200, 429]);
    expect(await status('sam@example.com')).toBe(200);

    limit.mockResolvedValue({ success: false });
    expect(await status('lou@example.com')).toBe(429);
    expect(sendEmail).toHaveBeenCalledTimes(6);
  });

  it('answers the same for registered and unknown addresses', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    const answers = await Promise.all(
      ['pat@example.com', 'nobody@example.com'].map(async (email) => {
        const response = await ask(email);

        return [response.status, await response.json()];
      }),
    );
    expect(answers[0]).toEqual(answers[1]);
  });

  it('stores no code or usable token, and nothing about the device', async () => {
    const { otp } = await askForCode('pat@example.com');
    const { token } = await signIn('sam@example.com');
    const [codes, sessions] = await env.DB.batch<Record<string, unknown>>([
      env.DB.prepare('SELECT * FROM "verification"'),
      env.DB.prepare('SELECT * FROM "session"'),
    ]);
    expect(codes!.results).toHaveLength(1);
    expect(JSON.stringify(codes!.results)).not.toContain(`"${otp}:`);
    expect(sessions!.results).toEqual([
      expect.objectContaining({ ipAddress: null, userAgent: null }),
    ]);
    // What is saved is only half of it: without our signature it opens nothing.
    const saved = String(sessions!.results[0]!.token);
    expect(token).not.toBe(saved);
    const attempts = await Promise.all(
      [saved, `${saved}.${'A'.repeat(43)}=`].map((made) =>
        call('GET', '/account', { token: made }),
      ),
    );
    expect(attempts.map(({ status }) => status)).toEqual([401, 401]);
  });

  it('says so when email is off or fails', async () => {
    const problem = vi.spyOn(console, 'error').mockReturnValue();
    const { EMAIL: _, ...withoutEmail } = testEnv();
    const off = await worker.fetch(
      new Request('https://api.test/v1/auth/email-otp/send-verification-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'pat@example.com', type: 'sign-in' }),
      }),
      withoutEmail,
      createExecutionContext(),
    );
    expect(off.status).toBe(503);

    sendEmail.mockRejectedValue(
      Object.assign(new Error('pat@example.com refused'), {
        code: 'E_DELIVERY_FAILED',
      }),
    );
    expect((await ask('pat@example.com')).status).toBe(503);
    expect(JSON.stringify(problem.mock.calls)).not.toContain('pat@');
  });

  it('can send with Resend, and logs a failure without the address', async () => {
    const problem = vi.spyOn(console, 'error').mockReturnValue();
    const send = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ id: '1' }))
      .mockResolvedValueOnce(
        Response.json({ message: 'pat@example.com refused' }, { status: 422 }),
      );
    const askResend = () =>
      ask('pat@example.com', { env: { RESEND_API_KEY: 'resend-key' } });
    expect((await askResend()).status).toBe(200);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(new Headers(init!.headers).get('authorization')).toBe(
      'Bearer resend-key',
    );
    expect(JSON.parse(init!.body as string)).toMatchObject({
      from: 'No Whining <codes@example.com>',
      to: 'pat@example.com',
    });

    expect((await askResend()).status).toBe(503);
    expect(problem.mock.calls).toEqual([
      ['Sign-in email was not sent', 'Resend 422'],
    ]);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('refuses to run with a missing or short secret, never a default one', async () => {
    const statuses = await Promise.all(
      ['', 'short', undefined].map(async (AUTH_SECRET) => {
        const response = await ask('pat@example.com', {
          env: { AUTH_SECRET } as Partial<Env>,
        });

        return response.status;
      }),
    );
    expect(statuses).toEqual([503, 503, 503]);
  });

  it('keeps the organizer key and the map working without a secret', async () => {
    const without = { env: { AUTH_SECRET: undefined } as unknown as Env };
    const stats = await call('GET', '/organizer/stats', {
      token: KEY,
      ...without,
    });
    expect(stats.status).toBe(200);
    const access = await call('GET', '/access', { token: 'old', ...without });
    expect(await access.json()).toEqual({ mode: 'open', allowed: true });
  });

  it('takes nothing a form on another website could send', async () => {
    const { email, otp } = await askForCode('pat@example.com');
    const statuses = await Promise.all(
      ['text/plain', 'application/x-www-form-urlencoded'].map(async (type) => {
        const response = await worker.fetch(
          new Request('https://api.test/v1/auth/sign-in/email-otp', {
            method: 'POST',
            headers: { 'Content-Type': type, Origin: 'https://evil.example' },
            body: JSON.stringify({ email, otp }),
          }),
          testEnv(),
          createExecutionContext(),
        );

        return response.status;
      }),
    );
    expect(statuses).toEqual([400, 400]);
    expect(await count('"session"')).toBe(0);
  });

  it('signs out one session and leaves the others', async () => {
    const [phone, tablet] = [
      await signIn('pat@example.com'),
      await signIn('pat@example.com'),
    ];
    expect(
      (await call('DELETE', '/account/session', { token: phone.token })).status,
    ).toBe(204);
    expect((await call('GET', '/account', { token: phone.token })).status).toBe(
      401,
    );
    expect(
      (await call('GET', '/account', { token: tablet.token })).status,
    ).toBe(200);
  });

  it('ends a session after 180 days without use', async () => {
    const { token } = await signIn('pat@example.com');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 100 * DAY_MS });
    expect((await call('GET', '/account', { token })).status).toBe(200);
    vi.setSystemTime(Date.now() + 100 * DAY_MS);
    expect((await call('GET', '/account', { token })).status).toBe(200);
    vi.setSystemTime(Date.now() + 181 * DAY_MS);
    expect((await call('GET', '/account', { token })).status).toBe(401);
  });
});

describe('the address on an account', () => {
  const start = (token: string, newEmail: string) =>
    call('POST', '/auth/email-otp/request-email-change', {
      token,
      body: { newEmail },
    });
  const finish = (token: string, newEmail: string, otp: string) =>
    call('POST', '/auth/email-otp/change-email', {
      token,
      body: { newEmail, otp },
    });

  it('changes once the new one is proven, and brings its registrations', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'registered@example.com')]);
    const { token } = await signIn('pat@example.com');
    expect((await start(token, 'registered@example.com')).status).toBe(200);
    const otp = lastCode();
    const wrong = otp === '000000' ? '111111' : '000000';
    expect((await finish(token, 'registered@example.com', wrong)).status).toBe(
      400,
    );
    expect((await finish(token, 'other@example.com', otp)).status).toBe(400);
    expect((await accountOf(token)).email).toBe('pat@example.com');

    expect((await finish(token, 'registered@example.com', otp)).status).toBe(
      200,
    );
    expect(await accountOf(token)).toMatchObject({
      email: 'registered@example.com',
      registrations: [{ vehicle: '1995 Discovery Green' }],
    });
  });

  it('cannot become one that has an account, and the answer does not tell', async () => {
    await signIn('taken@example.com');
    const { token } = await signIn('pat@example.com');
    sendEmail.mockClear();
    const [taken, free] = [
      await start(token, 'taken@example.com'),
      await start(token, 'free@example.com'),
    ];
    expect([taken.status, await taken.json()]).toEqual([
      free.status,
      await free.json(),
    ]);
    expect(sendEmail.mock.calls.map(([{ to }]) => to)).toEqual([
      'free@example.com',
    ]);
  });

  it('is only for someone signed in', async () => {
    expect((await start('', 'free@example.com')).status).toBe(401);
    expect((await finish('', 'free@example.com', '123456')).status).toBe(401);
  });
});

describe('app review', () => {
  const REVIEW = { REVIEW_EMAIL: 'review@example.com', REVIEW_CODE: '246810' };

  it('signs in with its own code, which is never emailed', async () => {
    await ask(REVIEW.REVIEW_EMAIL, { env: REVIEW });
    expect(sendEmail).not.toHaveBeenCalled();
    const body = { email: REVIEW.REVIEW_EMAIL, otp: REVIEW.REVIEW_CODE };
    expect((await verify(body)).status).toBe(200);
  });

  it('does not work for anyone else, for an administrator, or when it is off', async () => {
    const attempt = async (email: string, reviewEnv: Partial<Env>) => {
      await ask(email, { env: reviewEnv });

      return (await verify({ email, otp: REVIEW.REVIEW_CODE })).status;
    };

    expect(await attempt('pat@example.com', REVIEW)).toBe(400);
    expect(await attempt(REVIEW.REVIEW_EMAIL, {})).toBe(400);
    expect(
      await attempt(REVIEW.REVIEW_EMAIL, { ...REVIEW, REVIEW_CODE: '1' }),
    ).toBe(400);
    await call('POST', '/admin/administrators', {
      token: KEY,
      body: { email: REVIEW.REVIEW_EMAIL },
    });
    expect(await attempt(REVIEW.REVIEW_EMAIL, REVIEW)).toBe(400);
  });

  it('cannot be made an administrator', async () => {
    const added = await call('POST', '/admin/administrators', {
      token: KEY,
      env: REVIEW,
      body: { email: REVIEW.REVIEW_EMAIL },
    });
    expect(added.status).toBe(409);
  });
});

describe('registrations', () => {
  it('finds every vehicle under an address, before or after signing in', async () => {
    const early = await signIn('pat@example.com');
    const admin = await signInAdministrator();
    await importEntries(admin, [
      entry('1', 'Pat@Example.com'),
      entry('2', 'pat@example.com', { vehicle: '1967 Series IIA' }),
      entry('3', 'sam@example.com'),
    ]);
    const { registrations: found } = await accountOf(early.token);
    expect(found).toEqual([
      expect.objectContaining({ vehicle: '1995 Discovery Green' }),
      expect.objectContaining({ vehicle: '1967 Series IIA' }),
    ]);
    expect(found[0]).not.toHaveProperty('email');
  });

  it('can be imported again: corrections apply and links made by hand stay', async () => {
    const admin = await signInAdministrator();
    const { account, token } = await signIn('friend@example.com');
    await importEntries(admin, [
      entry('1', 'pta@example.com'),
      entry('2', 'sam@example.com'),
      entry('3', 'lou@example.com'),
    ]);
    const [first] = (await registrations(admin)).filter(
      ({ entryId }) => entryId === '1',
    );
    await call('PUT', '/account/access-request', {
      token,
      body: { name: 'Friend' },
    });
    const [{ userId } = { userId: '' }] = await requests(admin);
    expect(
      (
        await call('PUT', `/admin/registrations/${first!.id}/links/${userId}`, {
          token: admin,
        })
      ).status,
    ).toBe(204);
    expect(account.registrations).toEqual([]);

    const corrected = [
      entry('1', 'pat@example.com'),
      entry('2', 'sam@example.com'),
    ];
    const preview = await importEntries(admin, corrected, { dryRun: true });
    const changes = { added: 0, updated: 1, unchanged: 1, missing: 1 };
    expect(await preview.json<ImportSummary>()).toEqual(changes);
    expect((await registrations(admin)).map(({ email }) => email)).toContain(
      'pta@example.com',
    );

    await importEntries(admin, corrected);
    expect(await count('registrations')).toBe(3);
    expect((await accountOf(token)).registrations).toEqual([
      expect.objectContaining({ id: first!.id }),
    ]);
    await signIn('pat@example.com');
    expect(
      (await registrations(admin))
        .find(({ id }) => id === first!.id)!
        .users.map(({ email, via }) => [email, via])
        .sort(),
    ).toEqual([
      ['friend@example.com', 'administrator'],
      ['pat@example.com', 'email'],
    ]);

    await importEntries(admin, corrected, { removeMissing: true });
    expect(await count('registrations')).toBe(2);
    await call('DELETE', `/admin/registrations/${first!.id}/links/${userId}`, {
      token: admin,
    });
    expect((await accountOf(token)).registrations).toEqual([]);
  });

  it('refuses repeated entries, bad addresses and past years', async () => {
    const admin = await signInAdministrator();
    const good = entry('1', 'pat@example.com');
    const statuses = await Promise.all([
      importEntries(admin, [good, good]),
      importEntries(admin, [good, entry('2', 'not an address')]),
      importEntries(admin, [good], { year: YEAR - 1 }),
    ]);
    expect(statuses.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(await count('registrations')).toBe(0);
  });
});

describe('asking to join', () => {
  const askToJoin = (token: string, name = 'Alex') =>
    call('PUT', '/account/access-request', {
      token,
      body: { name, message: 'Riding with Pat' },
    });

  it('notifies the phones of administrators only, once per person', async () => {
    const admin = await signInAdministrator();
    const { token } = await signIn('alex@example.com');
    const claim = (session: string, digit: string) =>
      call('PUT', '/account/device', {
        token: session,
        body: { platform: 'ios', token: digit.repeat(64), sandbox: false },
      });
    await claim(admin, 'a');
    await claim(token, 'b');
    sendEmail.mockClear();

    await askToJoin(token);
    await askToJoin(token, 'Alexandra');
    expect(queue).toHaveBeenCalledTimes(1);
    const [job] = queue.mock.calls[0]!;
    expect(job.devices.map((device) => device.token)).toEqual(['a'.repeat(64)]);
    expect(JSON.stringify(job)).not.toContain('Alex');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await requests(admin)).toEqual([
      expect.objectContaining({
        name: 'Alexandra',
        email: 'alex@example.com',
        status: 'pending',
      }),
    ]);
  });

  it('emails administrators when none has a phone set up', async () => {
    await signInAdministrator();
    const { token } = await signIn('alex@example.com');
    sendEmail.mockClear();
    await askToJoin(token);
    expect(sendEmail.mock.calls.map(([{ to }]) => to)).toEqual([
      'admin@example.com',
    ]);
    expect(JSON.stringify(sendEmail.mock.calls)).not.toContain('alex@');
  });

  it('lets in someone approved, with or without a registration', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    const [registration] = await registrations(admin);
    await setAccess('registered');
    const [passenger, guest] = [
      await signIn('alex@example.com'),
      await signIn('guest@example.com'),
    ];
    expect(passenger.account.access.allowed).toBe(false);
    await askToJoin(passenger.token);
    await askToJoin(guest.token);
    const userIds = new Map(
      (await requests(admin)).map(({ email, userId }) => [email, userId]),
    );
    const answer = (email: string, decision: string, body = {}) =>
      call(
        'POST',
        `/admin/access-requests/${userIds.get(email) ?? 'nobody'}/${decision}`,
        { token: admin, body },
      );
    const linked = { registrationId: registration!.id };

    expect(
      (await answer('alex@example.com', 'approve', { registrationId: 9999 }))
        .status,
    ).toBe(404);
    expect((await answer('who@example.com', 'approve', linked)).status).toBe(
      404,
    );
    await answer('alex@example.com', 'approve', linked);
    await answer('guest@example.com', 'approve');
    expect(await accountOf(passenger.token)).toMatchObject({
      registrations: [{ id: registration!.id }],
      access: { allowed: true },
    });
    expect(await accountOf(guest.token)).toMatchObject({
      registrations: [],
      access: { allowed: true },
    });

    // Changing an approval to a refusal also removes the link.
    await answer('alex@example.com', 'decline');
    expect(await accountOf(passenger.token)).toMatchObject({
      registrations: [],
      request: { status: 'declined' },
      access: { allowed: false },
    });
    expect((await askToJoin(passenger.token)).status).toBe(409);
  });
});

describe('access', () => {
  const access = async (token?: string) =>
    (await call('GET', '/access', token ? { token } : {})).json<Access>();

  it('starts open to everyone, signed in or not', async () => {
    expect(await access()).toEqual({ mode: 'open', allowed: true });
    expect(await access('ended-session')).toEqual({
      mode: 'open',
      allowed: true,
    });
  });

  it('can be limited to registered attendees and administrators', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    const [pat, other] = [
      await signIn('pat@example.com'),
      await signIn('other@example.com'),
    ];
    expect((await setAccess('closed')).status).toBe(400);
    await setAccess('registered');
    const allowed = await Promise.all(
      [undefined, other.token, pat.token, admin].map(
        async (token) => (await access(token)).allowed,
      ),
    );
    expect(allowed).toEqual([false, false, true, true]);
  });

  it('limits groups and news on the server, but never someone in a group', async () => {
    const attend = async (
      method: string,
      path: string,
      headers: Record<string, string> = {},
      body?: unknown,
    ) => {
      const ctx = createExecutionContext();
      const response = await worker.fetch(
        new Request(`https://api.test/v1${path}`, {
          method,
          headers: { 'X-Event-Code': 'test-event', ...headers },
          body: body === undefined ? null : JSON.stringify(body),
        }),
        testEnv(),
        ctx,
      );
      await waitOnExecutionContext(ctx);

      return response;
    };

    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    const [pat, other] = [
      await signIn('pat@example.com'),
      await signIn('other@example.com'),
    ];
    const newGroup = { group: { name: 'Series' }, member: { name: 'Chris' } };
    const { group, token } = await (
      await attend('POST', '/groups', { 'X-Session': other.token }, newGroup)
    ).json<Membership>();

    await setAccess('registered');
    const entering = (headers: Record<string, string>) =>
      Promise.all(
        [
          attend('GET', '/event/groups', headers),
          attend('GET', '/announcements', headers),
          attend('POST', '/groups', headers, newGroup),
          attend('POST', `/groups/${group.code}/members`, headers, {
            name: 'Sam',
          }),
        ].map(async (response) => (await response).status),
      );
    expect(await entering({})).toEqual([403, 403, 403, 403]);
    expect(await entering({ 'X-Session': other.token })).toEqual([
      403, 403, 403, 403,
    ]);
    expect(await entering({ 'X-Session': pat.token })).toEqual([
      200, 200, 201, 201,
    ]);
    expect(
      await entering({ 'X-Session': pat.token, 'X-Event-Code': 'nope' }),
    ).toEqual([401, 401, 401, 401]);

    // The member who joined before the change.
    const member = { Authorization: `Bearer ${token}` };
    const inside = await Promise.all([
      attend('GET', `/groups/${group.code}`, member),
      attend('PUT', `/groups/${group.code}/position`, member, {
        lat: 44.61,
        lon: -69.465,
        at: Date.now(),
      }),
    ]);
    expect(inside.map(({ status }) => status)).toEqual([200, 204]);

    // Joining nearby sends a one-time request token next to the session.
    const position = { lat: 44.6124, lon: -69.4644, accuracy: 10 };
    const asking = { member: { name: 'Pat' }, position };
    const nearby = `/nearby/${group.id}/requests`;
    await attend('PUT', `/groups/${group.code}/nearby`, member, position);
    expect((await attend('POST', nearby, {}, asking)).status).toBe(403);

    const session = { 'X-Session': pat.token };
    const ticket = await (
      await attend('POST', nearby, session, asking)
    ).json<JoinTicket>();
    const joinStatus = await attend('GET', `${nearby}/me`, {
      ...session,
      Authorization: `Bearer ${ticket.token}`,
    });
    expect(await joinStatus.json()).toMatchObject({ status: 'pending' });
  });
});

describe('administrators', () => {
  it.each(
    root.routes
      .filter(({ path }) => path.startsWith('/v1/admin/'))
      .filter(({ method }) => method !== 'ALL')
      .map(({ method, path }) => `${method} ${path}`)
      .filter((endpoint, index, all) => all.indexOf(endpoint) === index),
  )('are the only ones who can use %s', async (endpoint) => {
    const { token } = await signIn('pat@example.com');
    const [method = '', path = ''] = endpoint.split(' ');
    const response = await call(
      method,
      path.replace('/v1', '').replace(/:(id|userId)/g, '1'),
      { token, ...(method === 'GET' ? {} : { body: {} }) },
    );
    // 401 is from the endpoints that take the organizer key.
    expect([401, 403]).toContain(response.status);
  });

  const PERSONAL = ['/admin/access-requests', '/admin/registrations'];

  it('keeps personal data from attendees, strangers and the shared key', async () => {
    const { token } = await signIn('pat@example.com');
    const status = async (path: string, as: string) =>
      (await call('GET', path, { token: as })).status;
    expect(
      await Promise.all(PERSONAL.map((path) => status(path, token))),
    ).toEqual([403, 403]);
    expect(
      await Promise.all(PERSONAL.map((path) => status(path, KEY))),
    ).toEqual([401, 401]);
    expect(
      (await importEntries(token, [entry('1', 'a@example.com')])).status,
    ).toBe(403);
  });

  it('are chosen with the organizer key, not by each other', async () => {
    const admin = await signInAdministrator();
    const add = (token: string) =>
      call('POST', '/admin/administrators', {
        token,
        body: { email: 'other@example.com' },
      });
    expect((await add(admin)).status).toBe(401);
    expect(
      (
        await call('PUT', '/admin/access', {
          token: admin,
          body: { mode: 'registered' },
        })
      ).status,
    ).toBe(401);

    const added = await (await add(KEY)).json<Administrator>();
    expect(await (await add(KEY)).json<Administrator>()).toEqual(added);
    const list = await call('GET', '/admin/administrators', { token: KEY });
    expect(
      (await list.json<Administrator[]>()).map(({ email }) => email),
    ).toEqual(['admin@example.com', 'other@example.com']);
  });

  it('can use the organizer endpoints until they are removed', async () => {
    const admin = await signInAdministrator();
    const { token } = await signIn('pat@example.com');
    const stats = async (as: string) =>
      (await call('GET', '/organizer/stats', { token: as })).status;
    expect(await Promise.all([stats(admin), stats(KEY), stats(token)])).toEqual(
      [200, 200, 401],
    );

    const list = await call('GET', '/admin/administrators', { token: KEY });
    const [{ id }] = (await list.json<Administrator[]>()) as [Administrator];
    await call('DELETE', `/admin/administrators/${id}`, { token: KEY });
    expect(await stats(admin)).toBe(401);
  });
});

describe('personal data', () => {
  it('goes with a deleted account, except the registration', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'admin@example.com')]);
    await call('PUT', '/account/access-request', {
      token: admin,
      body: { name: 'Pat' },
    });
    await call('PUT', '/account/device', {
      token: admin,
      body: { platform: 'ios', token: 'a'.repeat(64), sandbox: false },
    });
    await askForCode('admin@example.com');
    expect((await call('DELETE', '/account', { token: admin })).status).toBe(
      204,
    );

    const tables = [
      '"user"',
      '"session"',
      'join_requests',
      'administrators',
      'role_members',
      '"verification"',
      'registrations',
      'devices',
    ];
    expect(await Promise.all(tables.map(count))).toEqual([
      0, 0, 0, 0, 0, 0, 1, 0,
    ]);
    expect((await call('GET', '/account', { token: admin })).status).toBe(401);
  });

  it('is deleted on time by the daily job', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    await askForCode('pat@example.com');
    await call('PUT', '/account/access-request', {
      token: admin,
      body: { name: 'Pat' },
    });
    const left = () =>
      Promise.all(
        [
          '"verification"',
          'registrations',
          'join_requests',
          '"session"',
          '"user"',
        ].map(count),
      );
    const utc = (month: number, day: number) => Date.UTC(YEAR, month, day);

    await purge(env, Date.now());
    expect(await left()).toEqual([1, 1, 1, 1, 1]);
    // Set as if last used the day before the event ended, so only the calendar matters.
    await env.DB.prepare('UPDATE "session" SET "expiresAt" = ?')
      .bind(new Date(utc(1, 15) + 180 * DAY_MS).toISOString())
      .run();
    await env.DB.prepare('UPDATE "user" SET "updatedAt" = ?')
      .bind(new Date(utc(1, 15)).toISOString())
      .run();
    await purge(env, utc(5, 30));
    expect(await left()).toEqual([0, 1, 1, 1, 1]);
    await purge(env, utc(6, 1));
    expect(await left()).toEqual([0, 0, 0, 1, 1]);
    await purge(env, utc(8, 1));
    expect(await left()).toEqual([0, 0, 0, 0, 1]);
    await purge(env, utc(1, 15) + 549 * DAY_MS);
    expect(await left()).toEqual([0, 0, 0, 0, 0]);
  });

  it('that the previous version saved in the old tables is deleted too', async () => {
    await env.DB.batch(
      [
        "INSERT INTO users VALUES ('late', 0, 0)",
        "INSERT INTO emails VALUES ('late@example.com', 'late')",
        "INSERT INTO sign_in_codes VALUES ('a', 'b', 'late@example.com', 0, 0)",
      ].map((sql) => env.DB.prepare(sql)),
    );
    await purge(env);
    expect(
      await Promise.all(['users', 'emails', 'sign_in_codes'].map(count)),
    ).toEqual([0, 0, 0]);
  });

  it('moves on to the next event on July 1', () => {
    expect(
      ['2026-12-22', '2027-02-14', '2027-06-30', '2027-07-01'].map((day) =>
        eventYear(new Date(day)),
      ),
    ).toEqual([2027, 2027, 2027, 2028]);
  });
});
