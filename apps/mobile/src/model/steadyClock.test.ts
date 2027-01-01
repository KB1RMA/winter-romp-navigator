import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClock } from './steadyClock.ts';
import { matchFix, startMatching, whereabouts } from './trailMatch.ts';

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

/** A truck whose positions go through the clock and the matching, as in the driving view. */
const driving = () => {
  const { time, clock, pass } = pretend();
  const state = {
    match: startMatching({ trails: [], profileStep: 10, junctions: [] }),
  };

  return {
    pass,
    /** A position arrives, dated this far from the phone's time. Returns whether it was taken in. */
    hear: (ahead = 0) => {
      const before = state.match;
      state.match = matchFix(
        { trails: [], profileStep: 10, junctions: [] },
        before,
        {
          lon: -69.4,
          lat: 44.6,
          accuracy: 5,
          heading: null,
          speed: 4,
          at: clock.dated(time.wall + ahead),
        },
      );

      return state.match !== before;
    },
    see: () => whereabouts(state.match, clock.now()),
  };
};

test('one position dated in the future does not block the next, or hide a lost signal', () => {
  const { hear, pass, see } = driving();
  hear(60_000);
  const taken = [1, 2, 3].map(() => {
    pass(1_000);

    return hear();
  });
  assert.deepEqual(taken, [true, true, true]);
  pass(11_000);
  assert.deepEqual(see(), { status: 'old', ageMs: 11_000 });
});

test('a clock set back while driving does not freeze the truck, or hide a lost signal', () => {
  const { hear, pass, see } = driving();
  hear();
  pass(-60_000, 1_000);
  assert.ok(hear());
  // Set back again, with no position since.
  pass(-60_000, 11_000);
  assert.deepEqual(see(), { status: 'old', ageMs: 11_000 });
});

test('a position from before the phone slept is old when it wakes', () => {
  const { hear, pass, see } = driving();
  hear();
  pass(30_000, 200);
  assert.deepEqual(see(), { status: 'old', ageMs: 30_000 });
});
