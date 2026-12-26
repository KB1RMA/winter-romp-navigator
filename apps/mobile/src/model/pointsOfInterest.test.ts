import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LngLat } from './geo.ts';
import { buildObstacles } from './obstacles.ts';
import {
  alongTrail,
  buildPointsOfInterest,
  type Place,
} from './pointsOfInterest.ts';
import { addReport, noReports } from './reports.ts';

const place = (id: string, name: string, point: LngLat): Place => ({
  id,
  name,
  point,
  notes: '',
  unconfirmed: false,
});

const places = [
  place('wall', 'Steep Climb', [-69.4, 44.601]),
  place('lunch', 'Lunch', [-69.4, 44.602]),
  place('far', 'Far Rock', [-69.3, 44.6]),
];

const state = addReport(noReports, 'r1', {
  obstacle: { placeId: 'wall' },
  condition: 'winch',
  note: '',
  at: 1_800_000_000_000,
});

test('every place is a point of interest, by name, with its own reports', () => {
  const points = buildPointsOfInterest(places, buildObstacles(places, state));

  assert.deepEqual(
    points.map(({ id, placeId, reports }) => [id, placeId, reports.length]),
    [
      ['place:far', 'far', 0],
      // Nobody has to drive over lunch, but it is still a place.
      ['place:lunch', 'lunch', 0],
      ['place:wall', 'wall', 1],
    ],
  );
});

test('a trail lists what it passes, in the order it gets there', () => {
  const line: LngLat[] = [
    [-69.4, 44.603],
    [-69.4, 44.6],
  ];

  assert.deepEqual(
    alongTrail({ line }, places).map(({ id }) => id),
    ['lunch', 'wall'],
  );
});
