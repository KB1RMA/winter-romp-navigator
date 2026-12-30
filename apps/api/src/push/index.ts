import { waitingCount } from '../accounts/access';
import {
  configuredAdministrators,
  EMAILS_WITH_PERMISSION,
} from '../accounts/roles';
import type { Announcement, PushDevice } from '@romp/shared';
import { prepareApple } from './apple';
import { prepareGoogle } from './google';
import type { Outcome, PrepareSend, PushMessage, Send } from './types';
import { expiresAfterSeconds } from './types';

type Platform = PushDevice['platform'];
type Audience = 'everyone' | 'administrators' | { userIds: string[] };

export type PushJob = {
  announcement: PushMessage;
  platform: Platform;
  devices: PushDevice[];
  attempt: number;
};

/** Every device is its own request, and the free Workers plan allows 50 per run. */
const DEVICES_PER_JOB = 40;
const MAX_ATTEMPTS = 5;
const FIRST_RETRY_SECONDS = 60;

const PREPARE: Record<Platform, PrepareSend> = {
  ios: prepareApple,
  android: prepareGoogle,
};

const isSetUp = (env: Env): Record<Platform, boolean> => ({
  ios: Boolean(env.APNS_KEY && env.APNS_KEY_ID && env.APNS_TEAM_ID),
  android: Boolean(env.FCM_SERVICE_ACCOUNT),
});

export const saveDevice = (
  db: D1Database,
  device: PushDevice,
  sessionId: string,
) =>
  db
    .prepare(
      `INSERT INTO devices (token, platform, sandbox, registered_at, session_id, news)
       VALUES (?1, ?2, ?3, ?4, ?5, COALESCE((SELECT news FROM notification_settings
         JOIN "session" ON "session"."userId" = user_id WHERE "session"."id" = ?5), 1))
       ON CONFLICT (token) DO UPDATE SET sandbox = excluded.sandbox, registered_at = excluded.registered_at,
         session_id = excluded.session_id, news = excluded.news`,
    )
    .bind(
      device.token,
      device.platform,
      device.platform === 'ios' && device.sandbox ? 1 : 0,
      Date.now(),
      sessionId,
    )
    .run();

/** Those who answer requests to join. */
const ADMINISTRATORS_ONLY = `AND session_id IN (
  SELECT "session"."id" FROM "session"
  JOIN "user" ON "user"."id" = "session"."userId" AND "user"."emailVerified" = 1
  WHERE "user"."email" IN (${EMAILS_WITH_PERMISSION})
    AND "user"."id" NOT IN (SELECT user_id FROM notification_settings WHERE join_requests = 0))`;

/** Leaves out phones whose owner turned news off, signed in or not. */
const WANTING_NEWS = 'AND news = 1';

/** The phones certain people are signed in on. */
const THEIRS = `AND session_id IN (
  SELECT "id" FROM "session" WHERE "userId" IN (SELECT value FROM json_each(?)))`;

/** The condition for an audience, and what fills its placeholders. */
const only = (env: Env, audience: Audience): [string, ...string[]] => {
  if (audience === 'everyone') return [WANTING_NEWS];

  return audience === 'administrators'
    ? [
        ADMINISTRATORS_ONLY,
        'people',
        JSON.stringify(configuredAdministrators(env)),
      ]
    : [THEIRS, JSON.stringify(audience.userIds)];
};

const devicesOn = async (
  env: Env,
  platform: Platform,
  audience: Audience,
): Promise<PushDevice[]> => {
  const [condition, ...values] = only(env, audience);
  const { results } = await env.DB.prepare(
    `SELECT token, sandbox FROM devices WHERE platform = ? ${condition}`,
  )
    .bind(platform, ...values)
    .all<{ token: string; sandbox: number }>();

  return results.map(({ token, sandbox }) =>
    platform === 'ios'
      ? { platform, token, sandbox: sandbox === 1 }
      : { platform, token },
  );
};

/** Splits a message into jobs small enough for one run each. Returns how many devices it is for. */
const queueMessage = async (
  env: Env,
  announcement: PushMessage,
  audience: Audience,
) => {
  const setUp = isSetUp(env);
  const platforms: Platform[] = ['ios', 'android'];
  const counts = await Promise.all(
    platforms.map(async (platform) => {
      const devices = await devicesOn(env, platform, audience);
      if (devices.length === 0) return 0;

      if (!setUp[platform]) {
        console.warn(
          `Push is not set up for ${platform}; skipped ${devices.length} devices`,
        );

        return 0;
      }

      const jobs = Array.from(
        { length: Math.ceil(devices.length / DEVICES_PER_JOB) },
        (_, index): PushJob => ({
          announcement,
          platform,
          devices: devices.slice(
            index * DEVICES_PER_JOB,
            (index + 1) * DEVICES_PER_JOB,
          ),
          attempt: 1,
        }),
      );
      await Promise.all(jobs.map((job) => env.PUSH_QUEUE.send(job)));

      return devices.length;
    }),
  );

  return counts.reduce((sum, count) => sum + count, 0);
};

export const queueAnnouncement = (env: Env, announcement: Announcement) =>
  queueMessage(env, announcement, 'everyone');

/** Repeats replace each other on the phone, so a busy day shows one notification. */
export const queueForAdministrators = (
  env: Env,
  message: { title: string; body: string },
) =>
  queueMessage(
    env,
    { ...message, id: 0, createdAt: Date.now(), topic: 'access-request' },
    'administrators',
  );

/** Tells people that they have been let in. */
export const queueForUsers = (
  env: Env,
  userIds: string[],
  message: { title: string; body: string },
) =>
  queueMessage(
    env,
    { ...message, id: 0, createdAt: Date.now(), topic: 'approved' },
    { userIds },
  );

const trySend = async (send: Send, device: PushDevice): Promise<Outcome> => {
  try {
    return await send(device);
  } catch (error) {
    return { status: 'retry', reason: String(error) };
  }
};

/** Leaves alone any device that registered again since the announcement went out. */
const forget = async (
  db: D1Database,
  devices: PushDevice[],
  sentAt: number,
) => {
  if (devices.length === 0) return;
  const remove = db.prepare(
    'DELETE FROM devices WHERE token = ? AND registered_at <= ?',
  );
  await db.batch(devices.map(({ token }) => remove.bind(token, sentAt)));
};

/**
 * Counted when sending, so that a retry does not bring back an old number. The notice matters
 * more than the number, so it goes out without one if counting fails.
 */
const withBadge = async (
  env: Env,
  message: PushMessage,
): Promise<PushMessage> => {
  if (message.topic !== 'access-request') return message;

  try {
    return { ...message, badge: await waitingCount(env) };
  } catch (error) {
    console.error('Could not count who is waiting', error);

    return message;
  }
};

/** Sends one job, and queues another for just the devices worth trying again. */
export const deliver = async (env: Env, job: PushJob) => {
  const { announcement, platform, devices, attempt } = job;
  const send = await PREPARE[platform](env, await withBadge(env, announcement));
  const results = await Promise.all(
    devices.map(async (device) => ({
      device,
      outcome: await trySend(send, device),
    })),
  );

  const problems = results.flatMap(({ outcome }) =>
    'reason' in outcome ? [outcome.reason] : [],
  );
  if (problems.length > 0)
    console.error(
      `Announcement ${announcement.id}, attempt ${attempt}: ${problems.length} of ${devices.length} not delivered`,
      [...new Set(problems)],
    );

  await forget(
    env.DB,
    results
      .filter(({ outcome }) => outcome.status === 'gone')
      .map(({ device }) => device),
    announcement.createdAt,
  );

  const again = results.flatMap(({ device, outcome }) =>
    outcome.status === 'retry'
      ? [{ device, afterSeconds: outcome.afterSeconds ?? 0 }]
      : [],
  );
  if (again.length === 0) return;
  const delaySeconds = Math.max(
    FIRST_RETRY_SECONDS * 2 ** (attempt - 1),
    ...again.map(({ afterSeconds }) => afterSeconds),
  );
  const nextTry = Date.now() + delaySeconds * 1000;

  if (
    attempt >= MAX_ATTEMPTS ||
    nextTry > announcement.createdAt + expiresAfterSeconds(announcement) * 1000
  ) {
    console.error(
      `Announcement ${announcement.id}: gave up on ${again.length} devices`,
    );

    return;
  }

  await env.PUSH_QUEUE.send(
    {
      ...job,
      devices: again.map(({ device }) => device),
      attempt: attempt + 1,
    },
    { delaySeconds },
  );
};
