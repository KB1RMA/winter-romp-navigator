import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isForApi, isMember, visitorOf } from './members.ts';

const nobody = { administrator: false, registrations: [], request: null };
const registration = {
  id: 1,
  year: 2027,
  name: 'Pat',
  vehicle: '',
  partySize: 1,
};
const asked = (status: 'pending' | 'approved') => ({
  name: 'Pat',
  message: '',
  status,
  createdAt: 0,
});

const page = (cookie?: string) =>
  new Request(
    'https://map.example/trails',
    cookie ? { headers: { Cookie: cookie } } : {},
  );

const api = (status: number, account: object = nobody) => {
  const requests: Request[] = [];

  return {
    requests,
    fetch: (request: RequestInfo | URL) => {
      requests.push(request as Request);

      return Promise.resolve(Response.json(account, { status }));
    },
  };
};

test('the map is for registered and approved people, and administrators', () => {
  assert.equal(isMember(nobody), false);
  assert.equal(isMember({ ...nobody, request: asked('pending') }), false);
  assert.equal(isMember({ ...nobody, request: asked('approved') }), true);
  assert.equal(isMember({ ...nobody, registrations: [registration] }), true);
  assert.equal(isMember({ ...nobody, administrator: true }), true);
});

test('an older API with an open event does not open the map', async () => {
  const open = { ...nobody, access: { mode: 'open', allowed: true } };
  const cookie = '__Secure-better-auth.session_token=abc.def%3D';
  assert.equal(await visitorOf(page(cookie), api(200, open)), 'stranger');
});

test('asks the API with the session, and only when there is one', async () => {
  const withSession = api(200, { ...nobody, administrator: true });
  const cookie = 'other=1; better-auth.session_token=abc.def%3D; more=2';
  assert.equal(await visitorOf(page(cookie), withSession), 'member');
  const [request] = withSession.requests;
  assert.equal(request?.url, 'https://map.example/v1/account');
  assert.equal(request.headers.get('Authorization'), 'Bearer abc.def%3D');

  const without = api(200);
  assert.equal(await visitorOf(page('other=1'), without), 'signed-out');
  assert.equal(without.requests.length, 0);
  assert.equal(
    await visitorOf(page('better-auth.session_token=b'), api(401)),
    'signed-out',
  );
  assert.equal(
    await visitorOf(page('better-auth.session_token=b'), api(500)),
    'unknown',
  );
  assert.equal(
    await visitorOf(page('better-auth.session_token=b'), api(429)),
    'unknown',
  );
});

test('remembers a member for a minute, except when they open the page', async () => {
  const cookie = 'better-auth.session_token=remembered';
  const opening = new Request('https://map.example/', {
    headers: { Cookie: cookie, 'Sec-Fetch-Mode': 'navigate' },
  });
  const server = api(200, { ...nobody, administrator: true });
  await visitorOf(page(cookie), server, 0);
  await visitorOf(page(cookie), server, 59_000);
  assert.equal(server.requests.length, 1);
  await visitorOf(opening, server, 59_000);
  await visitorOf(page(cookie), server, 120_000);
  assert.equal(server.requests.length, 3);

  assert.equal(await visitorOf(opening, api(401), 121_000), 'signed-out');
  assert.equal(await visitorOf(page(cookie), api(401), 121_000), 'signed-out');
});

test('passes on signing in, and nothing else of the API', () => {
  const passed = (path: string) =>
    isForApi(new Request(`https://map.example${path}`));
  assert.deepEqual(
    ['/account', '/account/code', '/v1/auth/callback/google', '/privacy'].map(
      passed,
    ),
    [true, true, true, true],
  );
  assert.deepEqual(
    ['/', '/accounts', '/v1/admin/registrations', '/v1/groups'].map(passed),
    [false, false, false, false],
  );
});
