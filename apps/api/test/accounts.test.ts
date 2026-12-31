import type {
  Access,
  Account,
  ImportSummary,
  JoinTicket,
  Membership,
  PendingUser,
  RegisteredUser,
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
import { waitingCount } from '../src/accounts/access';
import { eventYear } from '../src/accounts/event-year';
import {
  notifyOfJoinRequest,
  notifyOfSignUp,
  SIGN_UP_EMAILS_PER_DAY,
} from '../src/accounts/notices';
import { addRole, ADMIN } from '../src/accounts/roles';
import type { PushJob } from '../src/push';
import { approve, migrate } from './session';
import { letsMembersOnMap } from '../src/web-page';

const YEAR = eventYear();
const DAY_MS = 24 * 60 * 60_000;

type Sent = { to: string; subject: string; text: string; html?: string };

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
  await addRole(env.DB, email, ADMIN);

  return (await signIn(email)).token;
};

const accountOf = async (token: string) =>
  (await call('GET', '/account', { token })).json<Account>();

const profile = (changes = {}) => ({
  name: 'Alex',
  attending: 'passenger',
  registeredAs: 'Pat Lee',
  vehicle: null,
  message: 'Riding with Pat',
  ...changes,
});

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
      'sign_up_emails',
      'registrations',
      'administrators',
      'role_members',
      'devices',
    ].map((table) => env.DB.prepare(`DELETE FROM ${table}`)),
  );
  sendEmail.mockReset().mockResolvedValue({});
  queue.mockReset().mockResolvedValue({});
  limit.mockReset().mockResolvedValue({ success: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('vehicles', () => {
  const vehicle = {
    kind: 'hybrid',
    year: 1972,
    model: 'Series III on a Discovery frame',
    color: 'green',
  };

  it('keeps one for each account, and deletes it with the account', async () => {
    const { token } = await signIn('pat@example.com');
    const save = (body: unknown) =>
      call('PUT', '/account/vehicle', { token, body });
    expect((await save(vehicle)).status).toBe(200);
    expect((await save({ ...vehicle, color: 'white' })).status).toBe(200);
    expect((await accountOf(token)).vehicle).toEqual({
      ...vehicle,
      color: 'white',
    });
    expect(await count('vehicles')).toBe(1);

    await call('DELETE', '/account', { token });
    expect(await count('vehicles')).toBe(0);
  });

  it('lets administrators find people by it', async () => {
    const { token } = await signIn('pat@example.com');
    await call('PUT', '/account/vehicle', { token, body: vehicle });
    const admin = await signInAdministrator();
    const users = await (
      await call('GET', '/admin/users', { token: admin })
    ).json<RegisteredUser[]>();
    expect(
      users.find(({ email }) => email === 'pat@example.com')?.vehicles,
    ).toEqual(['1972 Series III on a Discovery frame, green']);
  });

  it('refuses strangers and incomplete ones', async () => {
    const { token } = await signIn('pat@example.com');
    const save = (body: unknown, as?: string) =>
      call('PUT', '/account/vehicle', { body, ...(as ? { token: as } : {}) });
    expect((await save(vehicle)).status).toBe(401);
    expect((await save({ ...vehicle, model: ' ' }, token)).status).toBe(400);
    expect((await save({ ...vehicle, year: 95 }, token)).status).toBe(400);
    expect((await save({ ...vehicle, kind: 'boat' }, token)).status).toBe(400);
  });
});

describe('signing in by email', () => {
  it('trades an emailed code for a session, whatever the case of the address', async () => {
    const { token, account } = await signIn(' Pat@Example.com ');
    expect(account).toEqual({
      email: 'pat@example.com',
      name: '',
      connections: [],
      notifications: { news: true, joinRequests: true, signUps: true },
      passkeys: [],
      administrator: false,
      roles: [],
      permissions: [],
      year: YEAR,
      registrations: [],
      vehicle: null,
      request: null,
      access: { allowed: false },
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

  it('lays the code out so that mail apps recognize it', async () => {
    const { otp } = await askForCode('pat@example.com');
    const { subject, text, html = '' } = sendEmail.mock.calls.at(-1)![0];

    expect(subject).toBe(`${otp} is your No Whining verification code`);
    expect(text.split('\n')).toContain(otp);
    expect(html).toContain(`>${otp}</p>`);
    [text, html].forEach((words) => {
      expect(words).toContain('verification code');
      // A second long number could be taken for the code.
      expect(words.match(/\d{4,}/g)).toEqual([otp]);
    });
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

  it('lets nobody in as an organizer without a secret', async () => {
    const without = { env: { AUTH_SECRET: undefined } as unknown as Env };
    const stats = await call('GET', '/organizer/stats', {
      token: 'old',
      ...without,
    });
    expect(stats.status).toBe(401);
    const access = await call('GET', '/access', { token: 'old', ...without });
    expect(await access.json()).toEqual({ allowed: false });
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
    await addRole(env.DB, REVIEW.REVIEW_EMAIL, ADMIN);
    expect(await attempt(REVIEW.REVIEW_EMAIL, REVIEW)).toBe(400);
  });

  it('cannot be given a role', async () => {
    const admin = await signInAdministrator();
    const added = await call('POST', '/admin/roles/members', {
      token: admin,
      env: REVIEW,
      body: { email: REVIEW.REVIEW_EMAIL, role: ADMIN },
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
      body: profile({ name: 'Friend' }),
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
      body: profile({ name }),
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

  it('counts those waiting for an answer for the icon', async () => {
    const admin = await signInAdministrator();
    const alex = await signIn('alex@example.com');
    const sam = await signIn('sam@example.com');
    // Signed up without sending a profile, so there is nothing to answer yet.
    await signIn('lou@example.com');

    expect(await waitingCount(testEnv())).toBe(0);
    await askToJoin(alex.token);
    await askToJoin(sam.token, 'Sam');
    expect(await waitingCount(testEnv())).toBe(2);
    const [{ userId } = { userId: '' }] = await requests(admin);
    await call('POST', `/admin/access-requests/${userId}/decline`, {
      token: admin,
    });
    expect(await waitingCount(testEnv())).toBe(1);
  });

  it('emails administrators when none has a phone set up', async () => {
    await signInAdministrator();
    const { token } = await signIn('alex@example.com');
    sendEmail.mockClear();
    await askToJoin(token);
    expect(sendEmail.mock.calls.map(([{ to }]) => to)).toEqual([
      'admin@example.com',
    ]);
    expect(sendEmail.mock.calls[0]?.[0].text).toContain('alex@example.com');
  });

  it('lets in someone approved, with or without a registration', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    const [registration] = await registrations(admin);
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

describe('asking with a profile', () => {
  const send = (token: string, body: unknown) =>
    call('PUT', '/account/access-request', { token, body });
  const vehicle = {
    kind: 'land-rover',
    year: 1995,
    model: 'Discovery',
    color: 'green',
  };

  it('refuses one with anything missing, and tells nobody', async () => {
    await signInAdministrator();
    const { token } = await signIn('alex@example.com');
    sendEmail.mockClear();
    const answers = await Promise.all(
      [
        { name: 'Alex' },
        profile({ name: ' ' }),
        profile({ message: '' }),
        profile({ registeredAs: '' }),
        profile({ attending: 'lost' }),
        // Only a passenger has no vehicle.
        profile({ attending: 'registered' }),
      ].map((body) => send(token, body)),
    );
    expect(answers.map(({ status }) => status)).toEqual(Array(6).fill(400));
    expect(await count('join_requests')).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('shows administrators all of it, and keeps the vehicle', async () => {
    const admin = await signInAdministrator();
    const { token } = await signIn('alex@example.com');
    const asked = profile({ attending: 'registered', vehicle });
    expect((await send(token, asked)).status).toBe(200);
    expect(await requests(admin)).toMatchObject([
      {
        name: 'Alex',
        attending: 'registered',
        registeredAs: 'Pat Lee',
        message: 'Riding with Pat',
        vehicle: '1995 Discovery, green',
        status: 'pending',
      },
    ]);
    expect(await accountOf(token)).toMatchObject({
      vehicle,
      request: { attending: 'registered', registeredAs: 'Pat Lee' },
    });
  });
});

describe('telling people they are let in', () => {
  const approvals = () =>
    sendEmail.mock.calls
      .map(([email]) => email)
      .filter(({ subject }) => subject.startsWith("You're in"));
  const pushes = () =>
    queue.mock.calls
      .map(([job]) => job)
      .filter(({ announcement }) => announcement.topic === 'approved');

  const waitingWithPhone = async (email: string, digit: string) => {
    const { token } = await signIn(email);
    await call('PUT', '/account/device', {
      token,
      body: { platform: 'ios', token: digit.repeat(64), sandbox: false },
    });

    return token;
  };

  const idOf = async (admin: string, email: string) =>
    (await requests(admin)).find((person) => person.email === email)!.userId;

  it('emails and notifies the person approved, once, with the way to the map', async () => {
    const admin = await signInAdministrator();
    await waitingWithPhone('alex@example.com', 'a');
    await waitingWithPhone('other@example.com', 'b');
    const userId = await idOf(admin, 'alex@example.com');
    const answer = (decision: string) =>
      call('POST', `/admin/access-requests/${userId}/${decision}`, {
        token: admin,
        body: {},
      });

    await answer('decline');
    expect([approvals(), pushes()]).toEqual([[], []]);
    await answer('approve');
    await answer('approve');
    expect(approvals()).toMatchObject([{ to: 'alex@example.com' }]);
    expect(approvals()[0]!.text).toContain(`${env.PUBLIC_URL}/get-map`);
    // Only where people may sign in to the map's website with their account.
    expect(approvals()[0]!.text.includes(env.MAP_URL)).toBe(
      letsMembersOnMap(env),
    );
    expect(pushes()).toHaveLength(1);
    expect(pushes()[0]!.devices.map((device) => device.token)).toEqual([
      'a'.repeat(64),
    ]);
  });

  it('still notifies when the email fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const admin = await signInAdministrator();
    await waitingWithPhone('alex@example.com', 'a');
    const userId = await idOf(admin, 'alex@example.com');
    sendEmail.mockRejectedValue(new Error('no'));
    const answer = await call(
      'POST',
      `/admin/access-requests/${userId}/approve`,
      { token: admin, body: {} },
    );
    expect(answer.status).toBe(204);
    expect(pushes()).toHaveLength(1);
  });

  it('also when a registration or a role lets them in', async () => {
    const admin = await signInAdministrator();
    await signIn('pat@example.com');
    await signIn('mod@example.com');
    await importEntries(admin, [entry('1', 'pat@example.com')], {
      dryRun: true,
    });
    expect(approvals()).toEqual([]);
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    await call('POST', '/admin/roles/members', {
      token: admin,
      body: { email: 'mod@example.com', role: 'moderator' },
    });
    expect(approvals().map(({ to }) => to)).toEqual([
      'pat@example.com',
      'mod@example.com',
    ]);
    // Let in from the start, so there is nothing to tell.
    await importEntries(admin, [
      entry('1', 'pat@example.com'),
      entry('2', 'sam@example.com'),
    ]);
    expect(approvals()).toHaveLength(2);
  });
});

describe('access', () => {
  const access = async (token?: string) =>
    (await call('GET', '/access', token ? { token } : {})).json<Access>();

  it('is for nobody who has not been let in', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    const [pat, other] = [
      await signIn('pat@example.com'),
      await signIn('other@example.com'),
    ];
    const allowed = await Promise.all(
      [undefined, 'ended-session', other.token, pat.token, admin].map(
        async (token) => (await access(token)).allowed,
      ),
    );
    expect(allowed).toEqual([false, false, false, true, true]);
  });

  it('lists everyone who signed in as waiting, until they are answered', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'pat@example.com')]);
    await signIn('pat@example.com');
    const { token } = await signIn('new@example.com');
    const [waiting, ...others] = await requests(admin);
    expect(others).toEqual([]);
    expect(waiting).toMatchObject({
      email: 'new@example.com',
      name: '',
      status: 'pending',
    });

    const approved = await call(
      'POST',
      `/admin/access-requests/${waiting!.userId}/approve`,
      { token: admin, body: {} },
    );
    expect(approved.status).toBe(204);
    expect((await access(token)).allowed).toBe(true);
    expect(await requests(admin)).toMatchObject([{ status: 'approved' }]);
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
          headers,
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
    await approve('other@example.com');
    const { group, token } = await (
      await attend('POST', '/groups', { 'X-Session': other.token }, newGroup)
    ).json<Membership>();

    await env.DB.prepare('DELETE FROM join_requests').run();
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
    expect(response.status).toBe(403);
  });

  const PERSONAL = ['/admin/access-requests', '/admin/registrations'];

  it('keeps personal data from attendees and strangers', async () => {
    const { token } = await signIn('pat@example.com');
    const status = async (path: string, as: string) =>
      (await call('GET', path, { token: as })).status;
    expect(
      await Promise.all(PERSONAL.map((path) => status(path, token))),
    ).toEqual([403, 403]);
    expect(
      await Promise.all(PERSONAL.map((path) => status(path, 'guess'))),
    ).toEqual([401, 401]);
    expect(
      (await importEntries(token, [entry('1', 'a@example.com')])).status,
    ).toBe(403);
  });

  it('can use the organizer endpoints until their role is removed', async () => {
    const admin = await signInAdministrator();
    const { token } = await signIn('pat@example.com');
    const stats = async (as: string) =>
      (await call('GET', '/organizer/stats', { token: as })).status;
    expect(await Promise.all([stats(admin), stats(token)])).toEqual([200, 403]);

    await env.DB.prepare('DELETE FROM role_members').run();
    expect(await stats(admin)).toBe(403);
  });
});

describe('personal data', () => {
  it('goes with a deleted account, except the registration', async () => {
    const admin = await signInAdministrator();
    await importEntries(admin, [entry('1', 'admin@example.com')]);
    await call('PUT', '/account/access-request', {
      token: admin,
      body: profile({ name: 'Pat' }),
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
      body: profile({ name: 'Pat' }),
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

describe('notifications', () => {
  const told = () =>
    sendEmail.mock.calls
      .map(([email]) => email)
      .filter(({ subject }) => subject === 'Someone signed up');
  const choose = (token: string, body: unknown) =>
    call('PUT', '/account/notifications', { token, body });

  it('has everything on until it is turned off', async () => {
    const { token, account } = await signIn('pat@example.com');
    expect(account.notifications).toEqual({
      news: true,
      joinRequests: true,
      signUps: true,
    });
    await choose(token, { news: false });
    await choose(token, { signUps: false });
    expect((await accountOf(token)).notifications).toEqual({
      news: false,
      joinRequests: true,
      signUps: false,
    });
    expect((await choose(token, { news: 'no' })).status).toBe(400);
  });

  it('emails administrators who want it about each new account, once', async () => {
    await addRole(env.DB, 'boss@example.com', ADMIN);
    const quiet = await signInAdministrator('quiet@example.com');
    await choose(quiet, { signUps: false });

    // Sign-ins run the hook outside the request, so wait for it.
    sendEmail.mockClear();
    await signIn('new@example.com');
    await vi.waitFor(() => {
      expect(told().map(({ to }) => to)).toEqual(['boss@example.com']);
    });
    const [first] = told();
    expect(first?.text).toContain('Email: new@example.com');
    expect(first?.text).toContain('/organizer/requests/');
    expect(first?.text).toContain('turn off New sign-ups');

    // Signing in again tells nobody. The next new account shows the first has had its turn.
    await signIn('new@example.com');
    await signIn('newer@example.com');
    await vi.waitFor(() => {
      expect(told()).toHaveLength(2);
    });
  });

  const newcomer = { id: 'new-id', email: 'new@example.com', name: '' };

  it('stops sign-up emails at the daily limit, leaving the rest for codes', async () => {
    await addRole(env.DB, 'boss@example.com', ADMIN);
    await env.DB.batch(
      Array.from({ length: SIGN_UP_EMAILS_PER_DAY }, () =>
        env.DB.prepare('INSERT INTO sign_up_emails VALUES (?)').bind(
          Date.now(),
        ),
      ),
    );
    await notifyOfSignUp(testEnv(), newcomer);
    expect(told()).toEqual([]);

    await env.DB.prepare('UPDATE sign_up_emails SET sent_at = 0').run();
    await notifyOfSignUp(testEnv(), newcomer);
    expect(told()).toHaveLength(1);
  });

  it('signs people up even when the notice cannot be sent', async () => {
    const problem = vi.spyOn(console, 'error').mockReturnValue();
    await addRole(env.DB, 'boss@example.com', ADMIN);
    sendEmail.mockImplementation(({ subject }) =>
      subject === 'Someone signed up'
        ? Promise.reject(new Error('refused'))
        : Promise.resolve({}),
    );
    expect((await signIn('new@example.com')).token).not.toBe('');
    await vi.waitFor(() => {
      expect(problem).toHaveBeenCalled();
    });
  });

  it('leaves whoever turned requests off out of the email', async () => {
    await addRole(env.DB, 'boss@example.com', ADMIN);
    const quiet = await signInAdministrator('quiet@example.com');
    await choose(quiet, { joinRequests: false });
    sendEmail.mockClear();
    const { token } = await signIn('asking@example.com');
    await call('PUT', '/account/access-request', {
      token,
      body: profile({ name: 'Pat <Lee>' }),
    });
    const id = await env.DB.prepare(
      `SELECT "id" FROM "user" WHERE email = 'asking@example.com'`,
    ).first<string>('id');
    sendEmail.mockClear();
    await notifyOfJoinRequest(testEnv(), id ?? '');
    const [[sent] = []] = sendEmail.mock.calls;
    expect(sent?.text).toContain('Name: Pat <Lee>');
    expect(sent?.text).toContain('Email: asking@example.com');
    expect(sent?.text).toContain(`/organizer/requests/${id ?? ''}`);
    expect(sent?.text).toContain('turn off Requests to join');
    expect(sent?.html).toContain('Pat &lt;Lee&gt;');
    expect(sent?.html).not.toContain('<Lee>');
    expect(sendEmail.mock.calls.map(([{ to }]) => to)).toEqual([
      'boss@example.com',
    ]);
  });

  it('goes with a deleted account', async () => {
    const { token } = await signIn('pat@example.com');
    await choose(token, { news: false });
    await call('DELETE', '/account', { token });
    expect(await count('notification_settings')).toBe(0);
  });
});
