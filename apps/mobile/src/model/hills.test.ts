import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  climbOf,
  endsOf,
  gradesOf,
  heightsAlong,
  heightsFrom,
  hillsOf,
  steepness,
} from './hills.ts';

/** Feet at every 10 m, from the grade of each 10 m stretch. */
const profileOf = (grades: number[]) =>
  grades.reduce(
    (feet, grade) => [
      ...feet,
      (feet.at(-1) ?? 0) + (grade / 100) * 10 * 3.28084,
    ],
    [300],
  );
const run = (count: number, grade: number) =>
  Array.from({ length: count }, () => grade);
/** Flat, then down 12% for 100 m, then flat. */
const grades = [...run(20, 0), ...run(10, -12), ...run(20, 0)];
const trail = { profile: profileOf(grades), length: 500 };

const along = (way: 'forward' | 'backward') => {
  const heights = heightsAlong(trail, 10, way);
  assert.ok(heights);

  return heights;
};

test('finds a hill, and turns it into a climb the other way', () => {
  const [down, ...others] = hillsOf(along('forward'));
  assert.ok(down);
  assert.equal(others.length, 0);
  assert.equal(down.percent, -12);
  assert.ok(Math.abs(down.from - 200) <= 15 && Math.abs(down.to - 300) <= 15);
  const [up] = hillsOf(along('backward'));
  assert.equal(up?.percent, 12);
});

test('a single bad height is not a hill', () => {
  const profile = run(51, 300).map((feet, index) =>
    index === 25 ? feet + 3 : feet,
  );
  const heights = heightsAlong({ profile, length: 500 }, 10, 'forward');
  assert.ok(heights);
  assert.deepEqual(hillsOf(heights), []);
  assert.ok(climbOf(heights).up <= 3.01);
});

test('tells steep from very steep', () => {
  assert.deepEqual(
    [4, -9.4, 9.6, -12, 15, -22].map(steepness),
    [0, 0, 1, 1, 2, 2],
  );
});

test('unknown heights stay unknown', () => {
  assert.equal(
    heightsAlong({ profile: null, length: 500 }, 10, 'forward'),
    null,
  );
});

test('gives the ground from the truck on, and stops at the end', () => {
  const ahead = heightsFrom(along('forward'), 455, 400);
  assert.equal(ahead[0]?.at, 0);
  assert.equal(ahead.at(-1)?.at, 45);
  assert.deepEqual(heightsFrom(along('forward'), 500, 400), []);
});

test('adds up the climb and the descent', () => {
  const hill = heightsAlong(
    { profile: profileOf([...run(10, 10), ...run(5, -10)]), length: 150 },
    10,
    'forward',
  );
  assert.ok(hill);
  const { up, down } = climbOf(hill);
  assert.ok(Math.abs(up - 33) < 1 && Math.abs(down - 16) < 1);
});

test('a very short trail has no grade to speak of', () => {
  assert.deepEqual(
    gradesOf([
      { at: 0, feet: 0 },
      { at: 10, feet: 9 },
    ]),
    [0, 0],
  );
});

test('names the ends of a trail', () => {
  assert.deepEqual(
    endsOf([
      [10, 50],
      [10, 50.01],
    ]),
    ['South end', 'North end'],
  );
  assert.deepEqual(
    endsOf([
      [10, 50],
      [10.01, 50],
      [10.01, 50.01],
      [10, 50],
    ]),
    ['Loop, leaving east', 'Back at start'],
  );
});
