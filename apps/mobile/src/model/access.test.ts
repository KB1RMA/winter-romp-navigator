import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Access, Account } from '@romp/shared';
import {
  isHidden,
  isLocked,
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
const alone = { inGroup: false, recording: false };

test('stays open until the server clearly says no', () => {
  assert.equal(isLocked({ account: null, access: null }, alone), false);
  assert.equal(isLocked({ account: null, access: allowed }, alone), false);
  assert.equal(isLocked({ account: null, access: refused }, alone), true);
  assert.equal(
    isLocked({ account: account(refused), access: null }, alone),
    true,
  );
});

test('never locks someone in a group or recording', () => {
  const saved = { account: null, access: refused };
  assert.equal(isLocked(saved, { inGroup: true, recording: false }), false);
  assert.equal(isLocked(saved, { inGroup: false, recording: true }), false);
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
