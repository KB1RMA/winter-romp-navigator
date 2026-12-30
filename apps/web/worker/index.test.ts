import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './index.ts';

const MAP = 'the map';
const administrator = {
  administrator: true,
  registrations: [],
  request: null,
};

const fetcher = (answer: (request: Request) => Response) => ({
  fetch: (request: Request) => Promise.resolve(answer(request)),
});

const ASSETS = fetcher(() => new Response(MAP));
const API = fetcher(({ url }) =>
  url.endsWith('/v1/account')
    ? Response.json(administrator)
    : new Response('the API'),
);
const ACCESS = {
  ACCESS_TEAM_DOMAIN: 'https://team.cloudflareaccess.invalid',
  ACCESS_AUD: 'audience',
};

const visit = async (env: object, headers: object = {}, path = '/') => {
  const response = await (
    worker.fetch as unknown as (
      request: Request,
      env: object,
    ) => Promise<Response>
  )(
    new Request(`https://map.example${path}`, {
      headers: { ...headers },
    }),
    { ASSETS, ...env },
  );

  return [response.status, await response.text()] as const;
};

/** What a member's browser sends, and headers someone could make up. */
const COOKIE = { Cookie: 'better-auth.session_token=index.test' };
const FORGED = {
  ...COOKIE,
  'X-Romp-Map': '1',
  'Cf-Access-Jwt-Assertion': 'made.up.token',
  'Cf-Access-Authenticated-User-Email': 'admin@example.com',
};

test('without members, only Access lets anyone in', async () => {
  const settings = [
    ACCESS,
    { ...ACCESS, API },
    { ...ACCESS, API, MEMBERS: 'off' },
    { ...ACCESS, MEMBERS: 'on' },
    { API },
    {},
  ];
  const answers = await Promise.all(settings.map((env) => visit(env, FORGED)));
  assert.deepEqual(
    answers.map(([status]) => status),
    [403, 403, 403, 403, 503, 503],
  );
  answers.forEach(([, text]) => {
    assert.ok(!text.includes(MAP));
  });
  const [status] = await visit({ ...ACCESS, API }, {}, '/v1/auth/callback/x');
  assert.equal(status, 403);
});

test('with members, a session is needed and forged headers are not enough', async () => {
  const env = { ...ACCESS, API, MEMBERS: 'on' };
  const { Cookie: _, ...withoutCookie } = FORGED;
  assert.equal((await visit(env, withoutCookie))[0], 403);
  assert.deepEqual(await visit(env, COOKIE), [200, MAP]);
  assert.deepEqual(await visit(env, {}, '/account'), [200, 'the API']);
});

test('sends people to the account page, saying where they were going', async () => {
  const opening = { 'Sec-Fetch-Mode': 'navigate' };
  const stranger = fetcher(() =>
    Response.json({ ...administrator, administrator: false }),
  );

  const follow = async (api: object, headers: object) => {
    const response = await (
      worker.fetch as unknown as (
        request: Request,
        env: object,
      ) => Promise<Response>
    )(
      new Request('https://map.example/admin/people?a=1', {
        headers: { ...headers },
      }),
      { ASSETS, API: api, MEMBERS: 'on' },
    );

    return [response.status, response.headers.get('Location')];
  };

  assert.deepEqual(await follow(API, opening), [
    303,
    'https://map.example/account?to=%2Fadmin%2Fpeople%3Fa%3D1',
  ]);
  const waiting = { Cookie: 'better-auth.session_token=waiting' };
  assert.deepEqual(await follow(stranger, { ...opening, ...waiting }), [
    303,
    'https://map.example/account',
  ]);
  assert.deepEqual(await follow(stranger, waiting), [403, null]);
});

test('an API that is down is not a no', async () => {
  const down = fetcher(() => new Response(null, { status: 500 }));
  const cookie = { Cookie: 'better-auth.session_token=other' };
  const [status] = await visit({ API: down, MEMBERS: 'on' }, cookie);
  assert.equal(status, 503);
});
