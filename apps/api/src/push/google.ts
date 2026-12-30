import { signJwt } from './jwt';
import {
  collapseId,
  expiresAfterSeconds,
  type Outcome,
  payload,
  type PrepareSend,
  SEND_TIMEOUT_MS,
} from './types';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

type ServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};

const accessToken = async ({ client_email, private_key }: ServiceAccount) => {
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt(
    'RS256',
    private_key,
    { typ: 'JWT' },
    {
      iss: client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    },
  );
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`Google sign-in returned ${response.status}`);

  return (await response.json<{ access_token: string }>()).access_token;
};

const readOutcome = async (response: Response): Promise<Outcome> => {
  // Always read the body: an unread one holds its connection open.
  const text = await response.text();
  if (response.ok) return { status: 'sent' };

  const code = /"errorCode"\s*:\s*"(\w+)"/.exec(text)?.[1] ?? 'unknown';
  const reason = `Google ${response.status} ${code}`;
  if (code === 'UNREGISTERED') return { status: 'gone' };

  if (response.status === 429 || response.status >= 500) {
    const wait = Number(response.headers.get('retry-after'));

    return {
      status: 'retry',
      reason,
      ...(wait > 0 ? { afterSeconds: wait } : {}),
    };
  }

  return { status: 'failed', reason };
};

export const prepareGoogle: PrepareSend = async (env, announcement) => {
  const account = JSON.parse(env.FCM_SERVICE_ACCOUNT ?? '') as ServiceAccount;
  const { title, body, createdAt, badge } = announcement;
  const token = await accessToken(account);
  const age = Math.floor((Date.now() - createdAt) / 1000);
  const message = {
    notification: { title, body },
    data: Object.fromEntries(
      Object.entries(payload(announcement)).map(([key, value]) => [
        key,
        String(value),
      ]),
    ),
    android: {
      priority: 'HIGH',
      ttl: `${Math.max(0, expiresAfterSeconds(announcement) - age)}s`,
      notification: {
        channel_id: 'announcements',
        tag: collapseId(announcement),
        sound: 'default',
        ...(badge === undefined ? {} : { notification_count: badge }),
      },
    },
  };

  return async (device) =>
    readOutcome(
      await fetch(
        `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            message: { ...message, token: device.token },
          }),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        },
      ),
    );
};
