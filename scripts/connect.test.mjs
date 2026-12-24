import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectLines, retrace, tidyTrails } from './connect.mjs';
import { nearest, toMeters } from './geometry.mjs';

const [LON_M, LAT_M] = toMeters([1, 1]);
const at = ([x, y]) => [-69.4 + x / LON_M, 44.6 + y / LAT_M];
const meters = ([lon, lat]) => [
  Math.round((lon + 69.4) * LON_M),
  Math.round((lat - 44.6) * LAT_M),
];
const connect = (lines) =>
  Object.fromEntries(
    [
      ...connectLines(
        new Map(
          Object.entries(lines).map(([id, points]) => [id, points.map(at)]),
        ),
      ),
    ].map(([id, line]) => [id, line.map(meters)]),
  );

const ROAD = [
  [0, 0],
  [0, 400],
];

test('an end just short of a trail, or just past it, moves onto it', () => {
  const { road, short, past } = connect({
    road: ROAD,
    short: [
      [6, 100],
      [200, 100],
    ],
    past: [
      [-4, 300],
      [200, 300],
    ],
  });
  assert.deepEqual(short, [
    [0, 100],
    [200, 100],
  ]);
  assert.deepEqual(past, [
    [0, 300],
    [200, 300],
  ]);
  // The road gets a point at each, so the lines share it exactly.
  assert.deepEqual(road, [
    [0, 0],
    [0, 100],
    [0, 300],
    [0, 400],
  ]);
});

test('a longer gap is bridged, and a distant end is left alone', () => {
  const far = [
    [40, 300],
    [200, 300],
  ];
  const lines = connect({
    road: ROAD,
    gap: [
      [20, 100],
      [200, 100],
    ],
    far,
  });
  assert.deepEqual(lines.gap, [
    [0, 100],
    [20, 100],
    [200, 100],
  ]);
  assert.deepEqual(lines.far, far);
});

test('ends that meet each other near a road all reach it, at one point', () => {
  const { a, b } = connect({
    road: ROAD,
    // Comes back to the road further on, which must not count as meeting it here.
    a: [
      [6, 100],
      [150, 200],
      [0, 350],
    ],
    b: [
      [7, 103],
      [200, 50],
    ],
  });
  assert.equal(a[0][0], 0);
  assert.deepEqual(a[0], b[0]);
});

test('joined lines touch exactly', () => {
  const lines = connectLines(
    new Map([
      ['slanted', [at([0, 0]), at([137, 311])]],
      ['side', [at([75, 150]), at([300, 120])]],
    ]),
  );
  const [end] = lines.get('side');
  assert.ok(nearest(end, lines.get('slanted')).distance < 0.001);
  assert.ok(
    lines.get('slanted').some(([x, y]) => x === end[0] && y === end[1]),
  );
});

test('a traced stretch replaces only what it covers, whichever way it was traced', () => {
  const line = [0, 100, 200, 300, 400].map((y) => at([0, y]));
  const traced = [
    [5, 150],
    [8, 200],
    [5, 250],
  ].map(at);
  const expected = [
    [0, 0],
    [0, 100],
    [5, 150],
    [8, 200],
    [5, 250],
    [0, 300],
    [0, 400],
  ];
  assert.deepEqual(retrace(line, traced).map(meters), expected);
  assert.deepEqual(retrace(line, traced.toReversed()).map(meters), expected);
});

test('refuses a traced line for a trail that is not on the map', () => {
  assert.throws(
    () =>
      tidyTrails(
        { features: [] },
        { features: [{ properties: { trailId: 'gone' } }] },
      ),
    /gone/,
  );
});
