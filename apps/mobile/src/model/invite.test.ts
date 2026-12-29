import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGroupCode, parseInvite } from './invite.ts';

test('reads the group code from an invite', () => {
  assert.equal(parseInvite('romp://join/ABC234'), 'ABC234');
  assert.equal(parseInvite('romp://join/ABC234?event=CODE'), 'ABC234');
});

test('rejects every other QR code', () => {
  const others = [
    '',
    'ABC234',
    'https://example.com/join/ABC234',
    'romp://scout/ABC234',
    'romp://join/ABC234?next=evil',
    'romp://join/ABC234?event=CODE&next=evil',
    'romp://join/ABC234/more',
    // 0, 1, I, L, O and U are never in a code.
    'romp://join/ABC10L',
    'romp://join/ABC2345',
    'see romp://join/ABC234',
  ];
  assert.deepEqual(
    others.filter((scanned) => parseInvite(scanned)),
    [],
  );
});

test('reads typed group codes and explains bad ones', () => {
  assert.equal(parseGroupCode(' abc234 '), 'ABC234');
  assert.throws(() => parseGroupCode('ABC10L'), /never 0, O, 1/);
});
