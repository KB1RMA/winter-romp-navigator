import { env, exports } from 'cloudflare:workers';
import { beforeAll, expect, it } from 'vitest';
import { root } from '../src';
import { migrate } from './session';

/** Everything that answers someone who has not signed in. Think hard before adding to it. */
const PUBLIC = [
  // For people: who we are, and an account without the app.
  'GET /privacy',
  'GET /terms',
  'GET /support',
  'GET /account',
  'GET /account/problem',
  // Only with a link the app was given, and it shows whose account that is.
  'GET /account/connect',
  'POST /account/connect',
  'POST /account/code',
  'POST /account/verify',
  // Goes on to a provider's sign-in page.
  'GET /account/provider/:provider',
  'POST /account/sign-out',
  'POST /account/delete',
  // Read by Apple and Google, to link this domain to the app.
  'GET /.well-known/apple-app-site-association',
  'GET /.well-known/assetlinks.json',
  // For uptime checks.
  'GET /v1/health',
  // For signing in. The browser comes to the last three, not the app.
  'GET /v1/sign-in/options',
  'GET /v1/access',
  'POST /v1/auth/email-otp/send-verification-otp',
  'POST /v1/auth/sign-in/email-otp',
  'POST /v1/auth/sign-in/social',
  'GET /v1/auth/passkey/generate-authenticate-options',
  'POST /v1/auth/passkey/verify-authentication',
  'GET /v1/auth/expo-authorization-proxy',
  'GET /v1/auth/callback/:provider',
  'POST /v1/auth/callback/:provider',
];
const LIVE = 'GET /v1/groups/:code/live';

const endpoints = [
  ...new Set(
    root.routes
      .filter(({ method }) => method !== 'ALL')
      .map(({ method, path }) => `${method} ${path}`),
  ),
];

const request = (endpoint: string, headers: Record<string, string>) => {
  const [method = '', path = ''] = endpoint.split(' ');
  const filled = path
    .replace(':code', 'ABCDEF')
    .replace(/:(id|userId|memberId|requestId)/g, crypto.randomUUID());

  return exports.default.fetch(
    new Request(`https://api.test${filled}`, {
      method,
      headers: { 'CF-Connecting-IP': crypto.randomUUID(), ...headers },
      body: method === 'GET' ? null : '{}',
    }),
  );
};

beforeAll(migrate);

it('lists only public endpoints that exist', () => {
  expect(PUBLIC.filter((endpoint) => !endpoints.includes(endpoint))).toEqual(
    [],
  );
  expect(endpoints.length).toBeGreaterThan(50);
  // Middleware is listed as ALL. An endpoint made that way would be missed here.
  const everyMethod = root.routes.filter(({ method }) => method === 'ALL');
  expect(new Set(everyMethod.map(({ path }) => path))).toEqual(
    new Set(['/account/*', '/v1/auth/*']),
  );
});

it.each(
  endpoints.filter(
    (endpoint) => !PUBLIC.includes(endpoint) && endpoint !== LIVE,
  ),
)('%s refuses strangers, even with the event code', async (endpoint) => {
  const answers = [
    await request(endpoint, {}),
    await request(endpoint, {
      'X-Event-Code': env.EVENT_CODE,
      'X-Reporter': 'a'.repeat(64),
      'X-Session': 'made-up.session',
      Authorization: 'Bearer made-up.session',
    }),
  ];
  answers.forEach(({ status }) => {
    expect([401, 403]).toContain(status);
  });
});

it('does not open a live connection for strangers', async () => {
  const { webSocket } = await request(LIVE, {
    Upgrade: 'websocket',
    'Sec-WebSocket-Protocol': 'romp, made-up',
  });
  const closed = new Promise<number>((resolve) => {
    webSocket!.addEventListener('close', ({ code }) => {
      resolve(code);
    });
  });
  webSocket!.accept();
  expect(await closed).toBe(4001);
});

it('tells the app apart a missing sign-in from a wrong event code', async () => {
  const wrongCode = await request('GET /v1/announcements', {
    'X-Event-Code': 'nope',
  });
  expect(wrongCode.status).toBe(401);
  const noSession = await request('GET /v1/announcements', {
    'X-Event-Code': env.EVENT_CODE,
  });
  expect(noSession.status).toBe(403);
  expect(await noSession.json()).toMatchObject({ reason: 'sign-in' });
});
