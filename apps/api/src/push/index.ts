import type { Announcement, PushDevice } from '@romp/shared';
import { prepareApple } from './apple';
import { prepareGoogle } from './google';
import type { Outcome, PrepareSend, Send } from './types';
import { EXPIRES_AFTER_SECONDS } from './types';

type Platform = PushDevice['platform'];

export type PushJob = {
  announcement: Announcement;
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

export const saveDevice = (db: D1Database, device: PushDevice) =>
  db
    .prepare(
      `INSERT INTO devices (token, platform, sandbox, registered_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (token) DO UPDATE SET sandbox = excluded.sandbox, registered_at = excluded.registered_at`,
    )
    .bind(
      device.token,
      device.platform,
      device.platform === 'ios' && device.sandbox ? 1 : 0,
      Date.now(),
    )
    .run();

const devicesOn = async (
  db: D1Database,
  platform: Platform,
): Promise<PushDevice[]> => {
  const { results } = await db
    .prepare('SELECT token, sandbox FROM devices WHERE platform = ?')
    .bind(platform)
    .all<{ token: string; sandbox: number }>();

  return results.map(({ token, sandbox }) =>
    platform === 'ios'
      ? { platform, token, sandbox: sandbox === 1 }
      : { platform, token },
  );
};

/** Splits an announcement into jobs small enough for one run each. */
export const queueAnnouncement = async (
  env: Env,
  announcement: Announcement,
) => {
  const setUp = isSetUp(env);
  const platforms: Platform[] = ['ios', 'android'];
  await Promise.all(
    platforms.map(async (platform) => {
      const devices = await devicesOn(env.DB, platform);
      if (devices.length === 0) return;

      if (!setUp[platform]) {
        console.warn(
          `Push is not set up for ${platform}; skipped ${devices.length} devices`,
        );

        return;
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
    }),
  );
};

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

/** Sends one job, and queues another for just the devices worth trying again. */
export const deliver = async (env: Env, job: PushJob) => {
  const { announcement, platform, devices, attempt } = job;
  const send = await PREPARE[platform](env, announcement);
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
    nextTry > announcement.createdAt + EXPIRES_AFTER_SECONDS * 1000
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
