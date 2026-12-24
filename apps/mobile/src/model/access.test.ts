import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Access, Account } from '@romp/shared';
import {
  isHidden,
  isLocked,
  signedOut,
  withAnonymousAccess,
} from './access.ts';

const open: Access = { mode: 'open', allowed: true };
const refused: Access = { mode: 'registered', allowed: false };
const registered: Access = { mode: 'registered', allowed: true };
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
  assert.equal(isLocked({ account: null, access: open }, alone), false);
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

test('keeps access after a session ends, and opens when everyone is let in', () => {
  const had = { account: account(registered), access: null };
  assert.equal(isLocked(withAnonymousAccess(had, refused), alone), false);
  const lacked = { account: account(refused), access: null };
  assert.equal(isLocked(withAnonymousAccess(lacked, refused), alone), true);
  assert.equal(isLocked(withAnonymousAccess(lacked, open), alone), false);
});

test('signing out gives up access that came from the account', () => {
  assert.deepEqual(signedOut({ account: account(registered), access: null }), {
    account: null,
    access: refused,
  });
  assert.deepEqual(signedOut({ account: account(open), access: null }), {
    account: null,
    access: open,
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
