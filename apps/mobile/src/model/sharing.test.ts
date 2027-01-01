import assert from 'node:assert/strict';
import test from 'node:test';
import type { Position } from '@romp/shared';
import { isDue, sharingProblem } from './sharing.ts';

const NOW = 1_800_000_000_000;

const position = (
  seconds: number,
  accuracy: number | null,
  metersNorth = 0,
): Position => ({
  lat: 44.6 + metersNorth / 111_195,
  lon: -69.45,
  accuracy,
  heading: null,
  speed: null,
  at: NOW + seconds * 1000,
  source: 'app',
});

test('good positions go out as the truck moves, and once a minute when parked', () => {
  const last = position(0, 5);
  assert.equal(isDue(last, null), true);
  assert.equal(isDue(position(5, 5, 50), last), false);
  assert.equal(isDue(position(8, 5, 50), last), true);
  assert.equal(isDue(position(30, 5, 5), last), false);
  assert.equal(isDue(position(60, 5), last), true);
  assert.equal(isDue(position(-60, 5, 50), last), false);
});

test('a rough position does not replace a good one until it is a minute old', () => {
  const last = position(0, 5);
  assert.equal(isDue(position(30, 150, 200), last), false);
  assert.equal(isDue(position(60, 150, 200), last), true);
});

test('a good position corrects a rough one right away', () => {
  assert.equal(isDue(position(1, 10), position(0, 150)), true);
});

test('a rough position moves the truck only by more than its error', () => {
  const last = position(0, 150);
  assert.equal(isDue(position(10, 150, 100), last), false);
  assert.equal(isDue(position(10, 150, 200), last), true);
});

test('the person sharing is told when the group does not see a good position', () => {
  const at = (seconds: number) => NOW + seconds * 1000;
  const good = { lastSent: position(0, 5), usableFixAt: NOW };
  assert.equal(sharingProblem(good, at(60)), null);
  assert.match(sharingProblem(good, at(61)) ?? '', /^Waiting .* last position/);
  assert.match(
    sharingProblem({ ...good, lastSent: null }, at(61)) ?? '',
    /can't see your truck yet/,
  );
  assert.match(
    sharingProblem({ ...good, lastSent: position(0, 143) }, at(10)) ?? '',
    /±150 m/,
  );
  // Saved by a version of the app that did not note this.
  assert.equal(sharingProblem({ ...good, usableFixAt: null }, at(600)), null);
});
