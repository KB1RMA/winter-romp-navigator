import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Access, Account } from '@romp/shared';
import {
  asksPermissions,
  isHidden,
  isLocked,
  offersMap,
  signedOut,
  withAnonymousAccess,
} from './access.ts';

const refused: Access = { allowed: false };
const allowed: Access = { allowed: true };
const account = (access: Access): Account => ({
  email: 'pat@example.com',
  connections: [],
  administrator: false,
  year: 2027,
  registrations: [],
  request: null,
  access,
});
const alone = { inGroup: false, recording: false, hasMap: false };

test('starts with an account, unless this phone already has a map', () => {
  const unknown = { account: null, access: null };
  assert.equal(isLocked(unknown, alone), true);
  assert.equal(isLocked(unknown, { ...alone, hasMap: true }), false);
});

test('offers the first map to someone let in, over the tabs only', () => {
  const ready = { ...alone, allowed: true, putOff: false };
  assert.equal(offersMap('(tabs)', ready), true);
  assert.equal(offersMap('account', ready), false);
  assert.deepEqual(
    [
      { allowed: false },
      { putOff: true },
      { hasMap: true },
      { inGroup: true },
      { recording: true },
    ].map((change) => offersMap('(tabs)', { ...ready, ...change })),
    [false, false, false, false, false],
  );
});

test('explains permissions only after the account and the map', () => {
  assert.equal(asksPermissions('(tabs)', false), true);
  assert.equal(asksPermissions('drive', false), true);
  assert.equal(asksPermissions('account', false), false);
  assert.equal(asksPermissions('get-map', false), false);
  assert.equal(asksPermissions('organizer', false), false);
  assert.equal(asksPermissions('(tabs)', true), false);
});

test('follows what the server says', () => {
  assert.equal(isLocked({ account: null, access: allowed }, alone), false);
  assert.equal(isLocked({ account: null, access: refused }, alone), true);
  assert.equal(
    isLocked({ account: account(refused), access: null }, alone),
    true,
  );
});

test('never locks someone in a group or recording', () => {
  const saved = { account: null, access: refused };
  assert.equal(isLocked(saved, { ...alone, inGroup: true }), false);
  assert.equal(isLocked(saved, { ...alone, recording: true }), false);
});

test('keeps access after a session ends', () => {
  const had = { account: account(allowed), access: null };
  assert.equal(isLocked(withAnonymousAccess(had, refused), alone), false);
  const lacked = { account: account(refused), access: null };
  assert.equal(isLocked(withAnonymousAccess(lacked, refused), alone), true);
});

test('signing out gives up access that came from the account', () => {
  assert.deepEqual(signedOut({ account: account(allowed), access: null }), {
    account: null,
    access: refused,
  });
  assert.deepEqual(signedOut({ account: null, access: null }), {
    account: null,
    access: null,
  });
});

test('hides every route with a map while locked, and any route added later', () => {
  const routes = ['(tabs)', 'history', 'drive', 'something-new'];
  assert.deepEqual(
    routes.filter((route) => !isHidden(route, true)),
    [],
  );
  assert.deepEqual(
    routes.filter((route) => isHidden(route, false)),
    [],
  );
});

test('leaves signing in and joining a group open while locked', () => {
  assert.equal(isHidden('account', true), false);
  assert.equal(isHidden('join/[code]', true), false);
  assert.equal(isHidden('scan', true), false);
});
