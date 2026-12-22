import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGroupCode, parseInvite } from './invite.ts';

test('reads the group and event codes from an invite', () => {
  assert.deepEqual(parseInvite('romp://join/ABC234?event=CODE'), {
    code: 'ABC234',
    eventCode: 'CODE',
  });
  assert.deepEqual(
    parseInvite(
      `romp://join/ABC234?event=${encodeURIComponent('snow & ice?')}`,
    ),
    { code: 'ABC234', eventCode: 'snow & ice?' },
  );
});

test('rejects every other QR code', () => {
  const others = [
    '',
    'ABC234',
    'https://example.com/join/ABC234?event=CODE',
    'romp://scout/ABC234?event=CODE',
    'romp://join/ABC234',
    'romp://join/ABC234?event=',
    'romp://join/ABC234?event=%20',
    'romp://join/ABC234?event=%E0%A4%A',
    'romp://join/ABC234?event=a%0Ab',
    'romp://join/ABC234?event=CODE&next=evil',
    'romp://join/ABC234/more?event=CODE',
    // 0, 1, I, L, O and U are never in a code.
    'romp://join/ABC10L?event=CODE',
    'romp://join/ABC2345?event=CODE',
    'see romp://join/ABC234?event=CODE',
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
