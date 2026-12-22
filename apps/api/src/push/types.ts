import type { Announcement, PushDevice } from '@romp/shared';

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
  announcement: Announcement,
) => Promise<Send>;

/** An announcement is old news after this long, so stop trying to deliver it. */
export const EXPIRES_AFTER_SECONDS = 4 * 60 * 60;

export const SEND_TIMEOUT_MS = 10_000;

/** A copy with the same name replaces the first, so a repeated send shows once. */
export const collapseId = ({ id }: Announcement) => `announcement-${id}`;
