import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAlertDue, isWrongWay, REPEAT_MS } from './wrongWay.ts';

/** The times warned at, checking once a second. */
const warnings = (wrongAt: (second: number) => boolean, seconds: number) =>
  Array.from({ length: seconds }, (_, second) => second).reduce<number[]>(
    (times, second) => {
      const last = times.at(-1);
      const due = isAlertDue(
        wrongAt(second),
        last === undefined ? null : last * 1_000,
        second * 1_000,
      );

      return due ? [...times, second] : times;
    },
    [],
  );

test('only a settled wrong way at a current position counts', () => {
  assert.equal(isWrongWay('against', true), true);
  assert.equal(isWrongWay('against', false), false);
  assert.equal(isWrongWay('allowed', true), false);
  assert.equal(isWrongWay('unconfirmed', true), false);
  assert.equal(isWrongWay('one-way', true), false);
  assert.equal(isWrongWay(null, true), false);
});

test('warns on entering the wrong way, then at intervals', () => {
  const repeat = REPEAT_MS / 1_000;
  assert.deepEqual(
    warnings((second) => second >= 3, 3 + 2 * repeat + 1),
    [3, 3 + repeat, 3 + 2 * repeat],
  );
});

test('stops when it ends', () => {
  assert.deepEqual(
    warnings((second) => second < 2, 60),
    [0],
  );
});

test('a flickering position does not set off a burst', () => {
  const repeat = REPEAT_MS / 1_000;
  assert.deepEqual(
    warnings((second) => second % 2 === 0, 2 * repeat + 1),
    [0, repeat, 2 * repeat],
  );
});

test('warns at once when it starts again after a while', () => {
  assert.deepEqual(
    warnings((second) => second === 0 || second >= 45, 46),
    [0, 45],
  );
});
