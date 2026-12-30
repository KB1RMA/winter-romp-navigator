import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeFor, SIGNED_IN_URL, sessionIn } from './signIn.ts';

test('finds the session among other cookies', () => {
  assert.equal(sessionIn('better-auth.session_token=a.b%3D'), 'a.b%3D');
  assert.equal(
    sessionIn('x=1; __Secure-better-auth.session_token=a.b; y=2'),
    'a.b',
  );
  assert.equal(sessionIn('better-auth.state=1'), null);
  assert.equal(sessionIn('not-better-auth.session_token=1'), null);
  assert.equal(sessionIn(''), null);
});

test('keeps the session out of the router', () => {
  const returned = `${SIGNED_IN_URL}?cookie=secret`;
  assert.equal(routeFor(returned, false), null);
  assert.equal(routeFor(returned, true), '/account');
  assert.equal(routeFor('/signed-in?cookie=secret', false), null);
});

test('opens the map download from the approval email', () => {
  assert.equal(routeFor('https://api.nowhining.me/get-map', true), '/get-map');
  assert.equal(
    routeFor('https://api.nowhining.me/get-map?x=1', false),
    '/get-map',
  );
});

test('leaves every other link alone', () => {
  const links = ['romp://join/ABC234?event=X', '/group', '/signed-in-else'];
  assert.deepEqual(
    links.map((link) => routeFor(link, false)),
    links,
  );
});
