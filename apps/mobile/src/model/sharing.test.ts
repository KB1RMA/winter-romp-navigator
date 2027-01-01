import assert from 'node:assert/strict';
import test from 'node:test';
import type { Position } from '@romp/shared';
import {
  describeGroupPosition,
  isDue,
  SHARING_LIMIT_MS,
  sharingProblem,
} from './sharing.ts';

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
  // Parked: the good ones since then were not sent, but show that GPS still works.
  assert.equal(isDue(position(60, 150, 200), last, NOW + 55_000), false);
  assert.equal(isDue(position(115, 150, 200), last, NOW + 55_000), true);
});

test('a good position corrects a rough one right away', () => {
  assert.equal(isDue(position(1, 10), position(0, 150)), true);
});

test('a rough position moves the truck only by more than its error', () => {
  const last = position(0, 150);
  assert.equal(isDue(position(10, 150, 100), last), false);
  assert.equal(isDue(position(10, 150, 200), last), true);
});

test('a much better rough position does not wait', () => {
  const last = position(0, 240);
  assert.equal(isDue(position(10, 45, 20), last), true);
  assert.equal(isDue(position(5, 45, 20), last), false);
  assert.equal(isDue(position(10, 200, 20), last), false);
});

const at = (seconds: number) => NOW + seconds * 1000;
const sharing = {
  sharingUntil: NOW + SHARING_LIMIT_MS,
  lastSent: position(0, 5),
  usableFixAt: NOW,
  oldPositionLeft: false,
};

test('the person sharing is told when GPS is too weak', () => {
  assert.equal(sharingProblem(sharing, at(60)), null);
  const waiting = sharingProblem(sharing, at(61));
  assert.equal(waiting?.short, 'weak GPS');
  assert.match(waiting.full, /^Waiting .* last position/);
  const unsent = { ...sharing, lastSent: null };
  assert.match(
    sharingProblem(unsent, at(61))?.full ?? '',
    /can't see your truck yet/,
  );
  assert.match(
    sharingProblem({ ...unsent, oldPositionLeft: true }, at(61))?.full ?? '',
    /may still see an older position/,
  );
  assert.match(
    sharingProblem({ ...sharing, lastSent: position(0, 143) }, at(10))?.full ??
      '',
    /±150 m/,
  );
});

test('positions that do not get through are not blamed on GPS', () => {
  const working = { ...sharing, usableFixAt: at(200) };
  assert.equal(sharingProblem(working, at(150)), null);
  const problems = [
    working,
    { ...working, lastSent: position(0, 143) },
    { ...working, lastSent: null },
    // The phone's clock was an hour ahead when it last sent.
    { ...working, lastSent: position(3_600, 5) },
  ].map((state) => sharingProblem(state, at(200))?.short);
  assert.deepEqual(problems, Array(4).fill('not sending'));
});

test('a group says when its center is only approximate', () => {
  const group = { at: NOW };
  assert.equal(
    describeGroupPosition({ ...group, approximate: true }, NOW),
    'now · approximate',
  );
  assert.equal(
    describeGroupPosition({ ...group, approximate: false }, NOW),
    'now',
  );
  // From a server that does not say.
  assert.equal(describeGroupPosition(group, NOW), 'now');
});
