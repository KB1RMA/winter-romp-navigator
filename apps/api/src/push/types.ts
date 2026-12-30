import type { Announcement, PushDevice } from '@romp/shared';

/** An announcement, or a notice for certain people, which has no id of its own. */
export type PushMessage = Announcement & {
  topic?: 'access-request' | 'approved';
  /** The number for the app's icon. Left alone without one. */
  badge?: number;
};

export type Outcome =
  | { status: 'sent' }
  /** The app was removed, or the token was replaced. */
  | { status: 'gone' }
  | { status: 'retry'; reason: string; afterSeconds?: number }
  /** Trying again won't help, such as a wrong key. */
  | { status: 'failed'; reason: string };

export type Send = (device: PushDevice) => Promise<Outcome>;

/** Gets credentials ready once, then sends to any number of devices. */
export type PrepareSend = (
  env: Env,
  announcement: PushMessage,
) => Promise<Send>;

const HOUR = 60 * 60;

/** An announcement is old news after a few hours. Being let in is not, for a phone that was off. */
export const expiresAfterSeconds = ({ topic }: PushMessage) =>
  topic === 'approved' ? 14 * 24 * HOUR : 4 * HOUR;

export const SEND_TIMEOUT_MS = 10_000;

/** A copy with the same name replaces the first, so a repeated send shows once. */
export const collapseId = ({ id, topic }: PushMessage) =>
  topic ?? `announcement-${id}`;

/** Tells the app what was tapped. */
export const payload = ({ id, topic }: PushMessage) =>
  topic ? { topic } : { announcementId: id };
