import type { RegisteredUser } from '@romp/shared';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findUsers, standing, userName } from './people.ts';

const user = (changes: Partial<RegisteredUser>): RegisteredUser => ({
  userId: '1',
  email: 'pat@example.com',
  name: '',
  vehicles: [],
  status: 'pending',
  roles: [],
  createdAt: 0,
  ...changes,
});

test('finds people by every word typed, across name, address and vehicle', () => {
  const sam = user({ name: 'Sam Reed', vehicles: ['Blue Tacoma'] });
  const pat = user({});
  assert.deepEqual(findUsers([sam, pat], 'reed tacoma'), [sam]);
  assert.deepEqual(findUsers([sam, pat], 'pat@'), [sam, pat]);
  assert.deepEqual(findUsers([sam, pat], ''), [sam, pat]);
});

test('names someone and says where they stand', () => {
  assert.equal(userName(user({})), 'pat@example.com');
  assert.equal(standing(user({})), 'Has not asked to join');
  assert.equal(standing(user({ name: 'Pat' })), 'Waiting');
  assert.equal(
    standing(user({ roles: [{ id: 1, role: 'moderator' }] })),
    'Moderator',
  );
});
