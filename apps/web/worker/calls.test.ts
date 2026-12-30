import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forwardCall } from './calls.ts';

const SITE = 'https://map.example';
const COOKIE = 'other=1; __Secure-better-auth.session_token=abc.def%3D';

const send = async (path: string, { method = 'GET', headers = {} } = {}) => {
  const passed: Request[] = [];
  const response = await forwardCall(
    new Request(`${SITE}${path}`, { method, headers }),
    {
      fetch: (request) => {
        passed.push(request as Request);

        return Promise.resolve(new Response('the API'));
      },
    },
  );

  return { status: response.status, passed: passed[0] };
};

test('sends the session as the caller for accounts and moderation', async () => {
  const { passed } = await send('/api/v1/organizer/groups', {
    headers: { Cookie: COOKIE, Authorization: 'Bearer guessed-key' },
  });
  assert.equal(passed?.url, `${SITE}/v1/organizer/groups`);
  assert.equal(passed.headers.get('Authorization'), 'Bearer abc.def%3D');
  assert.equal(passed.headers.get('Cookie'), null);
});

test('sends it beside a group token elsewhere, never one the page made up', async () => {
  const { passed } = await send('/api/v1/groups/ABCDEF', {
    headers: {
      Cookie: COOKIE,
      Authorization: 'Bearer member',
      'X-Session': 'made-up',
    },
  });
  assert.equal(passed?.headers.get('Authorization'), 'Bearer member');
  assert.equal(passed.headers.get('X-Session'), 'abc.def%3D');
});

test('asks for the trail map as whoever is signed in', async () => {
  const { passed } = await send('/api/v1/map', { headers: { Cookie: COOKIE } });
  assert.equal(passed?.headers.get('X-Session'), 'abc.def%3D');
});

test('asks for the drone close-up as whoever is signed in', async () => {
  const { passed } = await send('/api/v1/map/close-up/clearing.webp', {
    headers: { Cookie: COOKIE, 'X-Session': 'made-up' },
  });
  assert.equal(passed?.headers.get('X-Session'), 'abc.def%3D');
});

test('takes changes only from the site itself', async () => {
  const change = (origin?: string) =>
    send('/api/v1/organizer/announcements', {
      method: 'POST',
      headers: { Cookie: COOKIE, ...(origin ? { Origin: origin } : {}) },
    });
  assert.equal((await change()).status, 403);
  assert.equal((await change('https://evil.example')).status, 403);
  assert.equal((await change(SITE)).status, 200);
});

test('passes on only the calls the site makes', async () => {
  const headers = { Cookie: COOKIE, Origin: SITE };
  const refused = await Promise.all([
    send('/api/v1/admin/administrators', { headers }),
    send('/api/v1/account/device', { method: 'PUT', headers }),
    send('/api/v1/account/access-request', { method: 'PUT', headers }),
    send('/api/v1/organizer/simulation', { headers }),
    send('/api/v1/groups', { method: 'POST', headers }),
    send('/api/v1/organizer/groups/a/b', { method: 'DELETE', headers }),
  ]);
  assert.deepEqual(
    refused.map(({ status, passed }) => [status, passed]),
    refused.map(() => [404, undefined]),
  );
});

test('does not ask the API about a session that is not there', async () => {
  const { status, passed } = await send('/api/v1/account');
  assert.equal(status, 401);
  assert.equal(passed, undefined);
});
