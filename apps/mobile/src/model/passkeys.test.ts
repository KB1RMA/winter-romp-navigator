import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canUsePasskeys } from './passkeys.ts';

const built = {
  platform: 'ios',
  server: ['ios', 'android'] as const,
  associatedDomains: ['webcredentials:api.example.com'],
  api: 'https://api.example.com/v1',
};

test('needs the server and, on iOS, a build made for its domain', () => {
  assert.equal(canUsePasskeys(built), true);
  assert.equal(canUsePasskeys({ ...built, server: ['android'] }), false);
  assert.equal(canUsePasskeys({ ...built, associatedDomains: [] }), false);
  assert.equal(
    canUsePasskeys({ ...built, api: 'https://other.example.com/v1' }),
    false,
  );
  assert.equal(
    canUsePasskeys({ ...built, api: 'http://localhost:8787' }),
    false,
  );
});

test('needs only the server on Android, and is not offered elsewhere', () => {
  const android = { ...built, platform: 'android', associatedDomains: [] };
  assert.equal(canUsePasskeys(android), true);
  assert.equal(canUsePasskeys({ ...android, server: ['ios'] }), false);
  assert.equal(canUsePasskeys({ ...built, platform: 'web' }), false);
});
