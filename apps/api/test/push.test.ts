import type { Announcement, PushDevice } from '@romp/shared';
import { env, exports } from 'cloudflare:workers';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { saveNotificationSettings } from '../src/accounts/preferences';
import { authenticate, endSession } from '../src/accounts/sessions';
import {
  deliver,
  type PushJob,
  queueAnnouncement,
  queueForAdministrators,
  saveDevice,
} from '../src/push';
import { askForAccess } from '../src/accounts/access';
import { administratorSession, sessionFor, signedInDatabase } from './session';

const testEnv = env as typeof env & {
  TEST_APPLE_PUBLIC_KEY: string;
  TEST_GOOGLE_PUBLIC_KEY: string;
};

const iphone = (digit: string, sandbox = false): PushDevice => ({
  platform: 'ios',
  token: digit.repeat(64),
  sandbox,
});
const android = (name: string): PushDevice => ({
  platform: 'android',
  token: `${name}:${'x'.repeat(40)}`,
});

type Sent = { url: string; headers: Headers; body: string };

/** Stands in for Apple and Google. Returns every request made, sign-in included. */
const mockServices = (
  reply: (sent: Sent) => Response = () => Response.json({}),
) => {
  const sent: Sent[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
    const { body } = init ?? {};
    const request = {
      url: url as string,
      headers: new Headers(init?.headers),
      body:
        body instanceof URLSearchParams ? body.toString() : (body as string),
    };
    sent.push(request);

    return Promise.resolve(
      request.url.startsWith('https://oauth2.googleapis.com/')
        ? Response.json({ access_token: 'google-access' })
        : reply(request),
    );
  });

  return sent;
};

const announcement = (createdAt = Date.now()): Announcement => ({
  id: 7,
  title: 'Lunch is on',
  body: 'Habitat shed',
  createdAt,
});

/** Runs one job and returns whatever it queued for later. */
const run = async (job: Partial<PushJob> & Pick<PushJob, 'devices'>) => {
  const send = vi.fn<Queue<PushJob>['send']>();
  await deliver(
    { ...env, PUSH_QUEUE: { send } as unknown as typeof env.PUSH_QUEUE },
    {
      announcement: announcement(),
      platform: job.devices[0]!.platform,
      attempt: 1,
      ...job,
    },
  );

  return send.mock.calls.map(([body, options]) => ({ body, options }));
};

const savedTokens = async () =>
  (
    await env.DB.prepare('SELECT token FROM devices').all<{ token: string }>()
  ).results.map(({ token }) => token);

const verifyJwt = async (
  jwt: string,
  pem: string,
  importAlgorithm: SubtleCryptoImportKeyAlgorithm,
  verifyAlgorithm: SubtleCryptoSignAlgorithm,
) => {
  const [header, claims, signature] = jwt.split('.') as [
    string,
    string,
    string,
  ];
  const decode = (part: string) =>
    Uint8Array.fromBase64(part, { alphabet: 'base64url' });
  const key = await crypto.subtle.importKey(
    'spki',
    Uint8Array.fromBase64(pem.replace(/-----[^-]+-----|\s/g, '')),
    importAlgorithm,
    false,
    ['verify'],
  );
  expect(
    await crypto.subtle.verify(
      verifyAlgorithm,
      key,
      decode(signature),
      new TextEncoder().encode(`${header}.${claims}`),
    ),
  ).toBe(true);
  const read = (part: string) =>
    JSON.parse(new TextDecoder().decode(decode(part))) as unknown;

  return { header: read(header), claims: read(claims) };
};

let session = '';
let organizerToken = '';
let sessionId = '';
beforeAll(async () => {
  session = await signedInDatabase();
  organizerToken = await administratorSession();
  sessionId = (await authenticate(env, session))!.session;
});
beforeEach(async () => {
  await env.DB.prepare('DELETE FROM devices').run();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('push', () => {
  it('goes from registration through the queue to Apple and Google', async () => {
    const post = (path: string, body: unknown) =>
      exports.default.fetch(
        new Request(`https://api.test/v1${path}`, {
          method: 'POST',
          headers: {
            'X-Session': session,
            Authorization: `Bearer ${organizerToken}`,
          },
          body: JSON.stringify(body),
        }),
      );
    const devices = [
      ...Array.from({ length: 45 }, (_, index) =>
        android(`phone-${String(index).padStart(2, '0')}`),
      ),
      iphone('a'),
    ];
    const statuses = await Promise.all(
      devices.map(async (device) => (await post('/devices', device)).status),
    );
    expect(new Set(statuses)).toEqual(new Set([204]));
    expect(
      (await post('/devices', { ...iphone('a'), token: '../../evil' })).status,
    ).toBe(400);

    const sent = mockServices();
    await post('/organizer/announcements', { title: 'Lunch is on' });

    await vi.waitFor(
      () => {
        const pushes = sent.filter(({ url }) => !url.includes('oauth2'));
        expect(pushes).toHaveLength(46);
      },
      { timeout: 10_000 },
    );
    // 45 Android devices take two jobs, and each signs in once.
    expect(sent.filter(({ url }) => url.includes('oauth2'))).toHaveLength(2);
  }, 15_000);

  it('signs Apple requests, reuses the token and picks the right service', async () => {
    const sent = mockServices();
    await run({ devices: [iphone('a'), iphone('b', true)] });
    await run({ devices: [iphone('c')] });

    expect(sent.map(({ url }) => url)).toEqual([
      `https://api.push.apple.com/3/device/${'a'.repeat(64)}`,
      `https://api.sandbox.push.apple.com/3/device/${'b'.repeat(64)}`,
      `https://api.push.apple.com/3/device/${'c'.repeat(64)}`,
    ]);
    const { headers, body } = sent[0]!;
    expect(headers.get('apns-topic')).toBe('me.nowhining.navigator');
    expect(headers.get('apns-collapse-id')).toBe('announcement-7');
    expect(JSON.parse(body)).toMatchObject({
      aps: { alert: { title: 'Lunch is on', body: 'Habitat shed' } },
    });

    const tokens = sent.map(({ headers }) => headers.get('authorization')!);
    expect(new Set(tokens).size).toBe(1);
    const { header, claims } = await verifyJwt(
      tokens[0]!.replace('bearer ', ''),
      testEnv.TEST_APPLE_PUBLIC_KEY,
      { name: 'ECDSA', namedCurve: 'P-256' },
      { name: 'ECDSA', hash: 'SHA-256' },
    );
    expect(header).toEqual({ alg: 'ES256', kid: 'TESTKEY123' });
    expect(claims).toMatchObject({ iss: 'TESTTEAM12' });
  });

  it('signs in to Google and addresses the announcements channel', async () => {
    const sent = mockServices();
    await run({ devices: [android('phone')] });

    const [signIn, push] = sent;
    const { claims } = await verifyJwt(
      new URLSearchParams(signIn!.body).get('assertion')!,
      testEnv.TEST_GOOGLE_PUBLIC_KEY,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      { name: 'RSASSA-PKCS1-v1_5' },
    );
    expect(claims).toMatchObject({ iss: 'push@test-project.example' });
    expect(push!.url).toBe(
      'https://fcm.googleapis.com/v1/projects/test-project/messages:send',
    );
    expect(push!.headers.get('authorization')).toBe('Bearer google-access');
    expect(JSON.parse(push!.body)).toMatchObject({
      message: {
        token: android('phone').token,
        data: { announcementId: '7' },
        android: { notification: { channel_id: 'announcements' } },
      },
    });
  });

  it('marks a notice for administrators as something other than news', async () => {
    const sent = mockServices();
    const notice = {
      ...announcement(),
      id: 0,
      topic: 'access-request' as const,
    };
    await run({ announcement: notice, devices: [iphone('a')] });
    await run({ announcement: notice, devices: [android('phone')] });

    const [toApple, , toGoogle] = sent;
    expect(toApple!.headers.get('apns-collapse-id')).toBe('access-request');
    expect(JSON.parse(toApple!.body)).toMatchObject({
      aps: { badge: 0 },
      topic: 'access-request',
    });
    expect(JSON.parse(toGoogle!.body)).toMatchObject({
      message: {
        data: { topic: 'access-request' },
        android: {
          notification: { tag: 'access-request', notification_count: 0 },
        },
      },
    });
    expect(toApple!.body + toGoogle!.body).not.toContain('announcementId');
  });

  it('counts who is waiting at each try, and goes out even if that fails', async () => {
    const sent = mockServices();
    const job: PushJob = {
      announcement: { ...announcement(), id: 0, topic: 'access-request' },
      platform: 'ios',
      devices: [iphone('a')],
      attempt: 1,
    };
    const badges = () =>
      sent.map(
        ({ body }) =>
          (JSON.parse(body) as { aps: { badge?: number } }).aps.badge,
      );

    await run(job);
    const found = await authenticate(env, await sessionFor('alex@example.com'));
    await askForAccess(env.DB, found!.user.id, {
      name: 'Alex',
      attending: 'registered',
      registeredAs: 'Alex',
      vehicle: null,
      message: 'Hello',
    });
    await run({ ...job, attempt: 2 });
    expect(badges()).toEqual([0, 1]);

    const problem = vi.spyOn(console, 'error').mockReturnValue();
    const broken = {
      prepare: () => {
        throw new Error('No database');
      },
    } as unknown as D1Database;
    await deliver({ ...env, DB: broken }, job);
    expect(badges()).toEqual([0, 1, undefined]);
    expect(problem).toHaveBeenCalledOnce();
  });

  it('keeps trying to say someone was let in for longer than news lasts', async () => {
    const sent = mockServices();
    const createdAt = Date.now();
    await run({
      announcement: announcement(createdAt),
      devices: [iphone('a')],
    });
    await run({
      announcement: { ...announcement(createdAt), topic: 'approved' },
      devices: [iphone('a')],
    });
    const hours = sent.map(({ headers }) =>
      Math.round(
        (Number(headers.get('apns-expiration')) - createdAt / 1000) / 3600,
      ),
    );
    expect(hours).toEqual([4, 14 * 24]);
    expect(JSON.parse(sent[1]!.body)).toMatchObject({ topic: 'approved' });
  });

  it('forgets devices that removed the app, but not ones it failed to reach', async () => {
    const [gone, wrongKey, removed, kept] = [
      iphone('a'),
      iphone('b'),
      android('removed'),
      android('kept'),
    ] as const;
    await Promise.all(
      [gone, wrongKey, removed, kept].map((device) =>
        saveDevice(env.DB, device, sessionId),
      ),
    );
    mockServices(({ url, body }) => {
      if (url.includes(gone.token))
        return Response.json({ reason: 'Unregistered' }, { status: 410 });
      if (url.includes(wrongKey.token))
        return Response.json(
          { reason: 'InvalidProviderToken' },
          { status: 403 },
        );

      return body.includes(removed.token)
        ? Response.json(
            { error: { details: [{ errorCode: 'UNREGISTERED' }] } },
            { status: 404 },
          )
        : Response.json({});
    });

    const sentAt = Date.now() + 1000;
    const later = [
      ...(await run({
        announcement: announcement(sentAt),
        devices: [gone, wrongKey],
      })),
      ...(await run({
        announcement: announcement(sentAt),
        devices: [removed, kept],
      })),
    ];
    expect(later).toEqual([]);
    expect((await savedTokens()).sort()).toEqual(
      [wrongKey.token, kept.token].sort(),
    );
  });

  it('keeps a device that registered again after the announcement', async () => {
    await saveDevice(env.DB, iphone('a'), sessionId);
    mockServices(() =>
      Response.json({ reason: 'Unregistered' }, { status: 410 }),
    );
    await run({
      announcement: announcement(Date.now() - 60_000),
      devices: [iphone('a')],
    });
    expect(await savedTokens()).toEqual([iphone('a').token]);
  });

  it('tries again later, only for devices that need it', async () => {
    mockServices(({ url }) =>
      url.includes('b'.repeat(64))
        ? Response.json({ reason: 'TooManyRequests' }, { status: 429 })
        : Response.json({}),
    );
    const [retry] = await run({ devices: [iphone('a'), iphone('b')] });
    expect(retry).toMatchObject({
      body: { devices: [iphone('b')], attempt: 2 },
      options: { delaySeconds: 60 },
    });
  });

  it('waits as long as Apple and Google ask, and survives a dropped connection', async () => {
    mockServices(() => Response.json({}, { status: 503 }));
    expect((await run({ devices: [iphone('a')] }))[0]?.options).toEqual({
      delaySeconds: 900,
    });

    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockServices(
      () =>
        new Response('', { status: 503, headers: { 'retry-after': '300' } }),
    );
    expect((await run({ devices: [android('phone')] }))[0]?.options).toEqual({
      delaySeconds: 300,
    });

    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockServices(() => {
      throw new Error('Network connection lost');
    });
    expect((await run({ devices: [iphone('a')] }))[0]?.options).toEqual({
      delaySeconds: 60,
    });
  });

  it('gives up after five tries, or once the announcement is old news', async () => {
    mockServices(() => Response.json({}, { status: 503 }));
    const devices = [iphone('a')];
    expect(await run({ devices, attempt: 5 })).toEqual([]);
    expect(
      await run({
        devices,
        announcement: announcement(Date.now() - 4 * 60 * 60_000),
      }),
    ).toEqual([]);
  });
});

describe('notification choices', () => {
  const queued = () => {
    const send = vi.fn<Queue<PushJob>['send']>();

    return {
      ...env,
      PUSH_QUEUE: { send } as unknown as typeof env.PUSH_QUEUE,
    };
  };

  const signedInPhone = async (email: string, name: string) => {
    const found = (await authenticate(env, await sessionFor(email)))!;
    await saveDevice(env.DB, android(name), found.session);

    return found;
  };

  it('keeps news off a phone, even once it is signed out', async () => {
    const { user, session: id } = await signedInPhone('q@example.com', 'quiet');
    await saveNotificationSettings(env.DB, user.id, { news: false });
    expect(await queueAnnouncement(queued(), announcement())).toBe(0);
    await endSession(env.DB, id);
    expect(await queueAnnouncement(queued(), announcement())).toBe(0);

    // Whoever signs in on it next gets their own choice.
    await signedInPhone('other@example.com', 'quiet');
    expect(await queueAnnouncement(queued(), announcement())).toBe(1);
  });

  it('leaves out administrators who turned requests off', async () => {
    const { user } = await signedInPhone('organizer@example.com', 'boss');
    const notice = { title: 'Someone', body: 'asked' };
    expect(await queueForAdministrators(queued(), notice)).toBe(1);
    await saveNotificationSettings(env.DB, user.id, { joinRequests: false });
    expect(await queueForAdministrators(queued(), notice)).toBe(0);
  });
});
