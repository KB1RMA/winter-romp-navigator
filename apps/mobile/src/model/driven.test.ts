import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  addCrumbs,
  crumbsAlong,
  crumbsFrom,
  describeDrives,
  type DrivenFix,
  drivesOf,
} from './driven.ts';
import type { LngLat } from './geo.ts';

/** About 160 m, running east. */
const trail = {
  id: 'ridge',
  line: [
    [-69.465, 44.61],
    [-69.463, 44.61],
  ] satisfies LngLat[],
};

/** A position every second along a straight line, about 5 m apart at the default. */
const drive = (from: LngLat, to: LngLat, steps = 32): DrivenFix[] =>
  Array.from({ length: steps + 1 }, (_, index) => ({
    lon: from[0] + ((to[0] - from[0]) * index) / steps,
    lat: from[1] + ((to[1] - from[1]) * index) / steps,
    at: index * 1_000,
  }));

const yearsFor = (fixes: DrivenFix[]) =>
  drivesOf([trail], { 2026: crumbsAlong(fixes) }, {}).get('ridge');

describe('drivesOf', () => {
  test('counts a trail driven end to end, either way', () => {
    const [start = [0, 0], end = [0, 0]] = trail.line;
    assert.deepEqual(yearsFor(drive(start, end))?.recorded, [2026]);
    assert.deepEqual(yearsFor(drive(end, start))?.recorded, [2026]);
  });

  test('says part of it for half a trail', () => {
    const found = yearsFor(drive([-69.465, 44.61], [-69.464, 44.61]));
    assert.deepEqual(found?.years, []);
    assert.deepEqual(found.partly, [2026]);
  });

  test('ignores crossing a trail, even a short one', () => {
    const short = {
      id: 'short',
      line: [
        [-69.4641, 44.61],
        [-69.4639, 44.61],
      ] satisfies LngLat[],
    };
    const crumbs = crumbsAlong(drive([-69.464, 44.6095], [-69.464, 44.6105]));
    const found = drivesOf([short], { 2026: crumbs }, {}).get('short');
    assert.deepEqual(found, { years: [], recorded: [], partly: [] });
  });

  test('ignores a parallel track well off the trail', () => {
    const found = yearsFor(drive([-69.465, 44.6103], [-69.463, 44.6103]));
    assert.deepEqual(found?.partly, []);
  });

  test('joins marked and recorded years', () => {
    const [start = [0, 0], end = [0, 0]] = trail.line;
    const found = drivesOf(
      [trail],
      { 2026: crumbsAlong(drive(start, end)) },
      { ridge: [2024] },
    ).get('ridge');
    assert.deepEqual(found?.years, [2024, 2026]);
    assert.equal(describeDrives(found), 'Driven 2024, 2026');
  });
});

describe('crumbs', () => {
  test('do not fill a gap in the signal', () => {
    const [first, last] = [
      { lon: -69.465, lat: 44.61, at: 0 },
      { lon: -69.463, lat: 44.61, at: 5_000 },
    ];
    assert.deepEqual(crumbsAlong([first, last]), []);
  });

  test('are left by a crawling truck, one position at a time', () => {
    // Under a meter a second.
    const fixes = drive([-69.465, 44.61], [-69.463, 44.61], 200);
    const walked = fixes.reduce<ReturnType<typeof crumbsFrom>>(
      ({ anchor, crumbs }, fix) => {
        const next = crumbsFrom(anchor, [fix]);

        return { anchor: next.anchor, crumbs: [...crumbs, ...next.crumbs] };
      },
      { anchor: null, crumbs: [] },
    );
    const found = drivesOf([trail], { 2026: walked.crumbs }, {}).get('ridge');
    assert.deepEqual(found?.recorded, [2026]);
  });

  test('are kept once however often the ground is driven', () => {
    const crumbs = crumbsAlong(drive([-69.465, 44.61], [-69.463, 44.61]));
    const known = addCrumbs([], crumbs);
    assert.ok(known.length > 0 && known.length < crumbs.length);
    assert.equal(addCrumbs(known, crumbs), known);
  });
});
