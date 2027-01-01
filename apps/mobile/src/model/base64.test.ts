import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toBytes } from './base64.ts';

test('every byte survives the trip through text', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, value) => value);
  const text = btoa(String.fromCharCode(...bytes));
  assert.deepEqual(toBytes(text), bytes);
});

test('no text is no bytes', () => {
  assert.equal(toBytes('').length, 0);
});
