import assert from 'node:assert/strict';
import { test } from 'node:test';
import { properAddress } from './address.ts';

test('sends www to the address without it', () => {
  assert.equal(
    properAddress('https://www.site.test/terms?a=1'),
    'https://site.test/terms?a=1',
  );
  assert.equal(properAddress('https://site.test/terms'), null);
});
