import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClock } from './steadyClock.ts';

const pretend = () => {
  const time = { wall: 100_000, elapsed: 0 };
  const clock = createClock(
    () => time.wall,
    () => time.elapsed,
  );

  const pass = (wall: number, elapsed = wall) => {
    time.wall += wall;
    time.elapsed += elapsed;
  };

  return { time, clock, pass };
};

test('a position is as old as the device says', () => {
  const { time, clock } = pretend();
  assert.equal(clock.now() - clock.dated(time.wall - 3_000), 3_000);
});

test('a position dated in the future counts as from now, and then gets old', () => {
  const { time, clock, pass } = pretend();
  const at = clock.dated(time.wall + 60_000);
  assert.equal(at, clock.now());
  pass(12_000);
  assert.equal(clock.now() - at, 12_000);
});

test('a clock set back does not make a position newer, or block the next one', () => {
  const { time, clock, pass } = pretend();
  const at = clock.dated(time.wall);
  pass(-60_000, 2_000);
  assert.equal(clock.now() - at, 2_000);
  pass(1_000);
  assert.equal(clock.dated(time.wall) - at, 3_000);
});

test('time asleep counts, even when only the wall clock saw it', () => {
  const { time, clock, pass } = pretend();
  const at = clock.dated(time.wall);
  pass(30_000, 0);
  assert.equal(clock.now() - at, 30_000);
});
