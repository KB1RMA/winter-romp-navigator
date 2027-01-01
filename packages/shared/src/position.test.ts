import assert from 'node:assert/strict';
import test from 'node:test';
import { isRough, isShareable } from './position.ts';

test('a position is good, rough or held back by its error', () => {
  const judge = (accuracy: number | null) => [
    isRough({ accuracy }),
    isShareable({ accuracy }),
  ];
  assert.deepEqual(judge(40), [false, true]);
  assert.deepEqual(judge(41), [true, true]);
  assert.deepEqual(judge(250), [true, true]);
  assert.deepEqual(judge(251), [true, false]);
  assert.deepEqual(judge(null), [true, false]);
});
