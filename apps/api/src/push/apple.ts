import {
  collapseId,
  expiresAfterSeconds,
  type Outcome,
  payload,
  type PrepareSend,
  SEND_TIMEOUT_MS,
} from './types';

const HOST = 'https://api.push.apple.com';
const SANDBOX_HOST = 'https://api.sandbox.push.apple.com';

/** Apple asks senders to wait this long after a server error. */
const SERVER_ERROR_WAIT_SECONDS = 15 * 60;

const GONE = ['Unregistered', 'ExpiredToken', 'BadDeviceToken'];

const readOutcome = async (response: Response): Promise<Outcome> => {
  // Always read the body: an unread one holds its connection open.
  const text = await response.text();
  if (response.ok) return { status: 'sent' };

  const reason = /"reason"\s*:\s*"(\w+)"/.exec(text)?.[1] ?? 'unknown';
  const described = `Apple ${response.status} ${reason}`;
  if (GONE.includes(reason)) return { status: 'gone' };
  if (response.status >= 500)
    return {
      status: 'retry',
      reason: described,
      afterSeconds: SERVER_ERROR_WAIT_SECONDS,
    };
  if (response.status === 429 || reason === 'ExpiredProviderToken')
    return { status: 'retry', reason: described };

  return { status: 'failed', reason: described };
};

export const prepareApple: PrepareSend = async (env, announcement) => {
  const { title, body, createdAt, badge } = announcement;
  const token = await env.EVENT_HUB.getByName('event').appleToken();
  const request = {
    method: 'POST',
    headers: {
      authorization: `bearer ${token}`,
      'apns-topic': env.APNS_TOPIC,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-collapse-id': collapseId(announcement),
      'apns-expiration': String(
        Math.floor(createdAt / 1000) + expiresAfterSeconds(announcement),
      ),
    },
    body: JSON.stringify({
      aps: {
        alert: { title, body },
        sound: 'default',
        ...(badge === undefined ? {} : { badge }),
      },
      ...payload(announcement),
    }),
  };

  return async (device) => {
    const host =
      device.platform === 'ios' && device.sandbox ? SANDBOX_HOST : HOST;

    return readOutcome(
      await fetch(`${host}/3/device/${device.token}`, {
        ...request,
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      }),
    );
  };
};
