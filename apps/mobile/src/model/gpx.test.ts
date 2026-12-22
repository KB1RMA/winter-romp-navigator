import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gpxToMap } from '../../../../scripts/trails.mjs';
import { distanceMeters, formatAge, lengthMiles } from './geo.ts';
import { toGpx } from './gpx.ts';

test('scouted tracks round-trip into the official map', () => {
  const points = [
    { lon: -69.47, lat: 44.61, ele: 50.04, at: 1_700_000_000_000 },
    { lon: -69.46, lat: 44.62, ele: null, at: null },
  ];
  const gpx = toGpx(
    [
      {
        name: "Tom & Jerry's <Hill>",
        oneWay: true,
        difficulty: 'hard',
        notes: 'Icy "ledge"',
        points,
      },
    ],
    [{ name: 'Shed', notes: 'Lunch', coordinates: [-69.4, 44.6] }],
  );
  const { trails, places } = gpxToMap(gpx);
  const { name, oneWay, difficulty } = trails.features[0]?.properties ?? {};
  assert.deepEqual(
    { name, oneWay, difficulty },
    { name: "Tom & Jerry's <Hill>", oneWay: true, difficulty: 'hard' },
  );
  assert.deepEqual(trails.features[0]?.geometry.coordinates, [
    [-69.47, 44.61],
    [-69.46, 44.62],
  ]);
  assert.equal(places.features[0]?.properties.notes, 'Lunch');
});

test('measures distance and age', () => {
  assert.ok(Math.abs(distanceMeters([-69, 44], [-69, 45]) - 111_195) < 5);
  assert.equal(lengthMiles([[-69, 44]]), 0);
  assert.equal(formatAge(0, 59_000), 'now');
  assert.equal(formatAge(0, 12 * 60_000), '12 min ago');
});
