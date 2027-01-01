import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeProblem, toFix } from './location.ts';

const coords = {
  longitude: -70.1,
  latitude: 44.2,
  accuracy: 6,
  altitude: null,
  altitudeAccuracy: null,
  heading: 90,
  speed: 2,
};

test('a position keeps its time', () => {
  assert.deepEqual(toFix(coords, 1_000), {
    lon: -70.1,
    lat: 44.2,
    accuracy: 6,
    heading: 90,
    speed: 2,
    at: 1_000,
  });
});

test('a heading or speed the browser does not know is null', () => {
  const fix = toFix({ ...coords, heading: NaN, speed: null }, 1_000);
  assert.equal(fix.heading, null);
  assert.equal(fix.speed, null);
});

test('a refusal says how to allow it', () => {
  assert.match(describeProblem({ code: 1 }), /^Allow location/);
  assert.match(describeProblem({ code: 2 }), /cannot find its position/);
});
