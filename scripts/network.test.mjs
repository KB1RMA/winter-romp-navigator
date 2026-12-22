import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toMeters } from './geometry.mjs';
import { buildNetwork } from './network.mjs';

const [LON_M, LAT_M] = toMeters([1, 1]);
const at = ([x, y]) => [-69.4 + x / LON_M, 44.6 + y / LAT_M];
const trail = (id, points, properties = {}) => ({
  type: 'Feature',
  id,
  properties: {
    id,
    name: id,
    notes: '',
    direction: 'unmarked',
    oneWay: false,
    frozenOnly: false,
    unconfirmed: false,
    difficulty: null,
    ...properties,
  },
  geometry: { type: 'LineString', coordinates: points.map(at) },
});
const arrow = (trailId, point, bearing) => ({
  properties: { trailId, bearing },
  geometry: { type: 'Point', coordinates: at(point) },
});
const map = (trails, arrows = []) => ({
  trails: { features: trails },
  arrows: { features: arrows },
});
const exitsOf = ({ exits }) =>
  exits
    .map(({ bearing, trails }) => [
      bearing,
      trails.map(({ trailId }) => trailId).toSorted(),
    ])
    .toSorted(([a], [b]) => a - b);

const MAIN = [
  [0, 0],
  [0, 400],
];

test('a trail that joins another makes a junction with three ways out', () => {
  const { junctions } = buildNetwork(
    map([
      trail('main', MAIN),
      trail('side', [
        [0, 200],
        [200, 200],
      ]),
    ]),
  );
  assert.equal(junctions.length, 1);
  assert.deepEqual(exitsOf(junctions[0]), [
    [0, ['main']],
    [90, ['side']],
    [180, ['main']],
  ]);
  assert.deepEqual(junctions[0].visits, [
    { trailId: 'main', at: 200 },
    { trailId: 'side', at: 0 },
  ]);
});

test('trails that cross mid-way, or stop just short, still meet', () => {
  const { junctions } = buildNetwork(
    map([
      trail('main', MAIN),
      trail('cross', [
        [-150, 100],
        [150, 100],
      ]),
      trail('short', [
        [22, 300],
        [200, 300],
      ]),
      trail('apart', [
        [40, 390],
        [200, 390],
      ]),
    ]),
  );
  assert.deepEqual(
    junctions.map(({ exits }) => exits.length).toSorted(),
    [3, 4],
  );
});

test('a named hill on a longer trail shares its way out', () => {
  const { junctions } = buildNetwork(
    map([
      trail('main', MAIN),
      trail('hill', [
        [2, 150],
        [2, 250],
      ]),
    ]),
  );
  const names = junctions.map((junction) =>
    exitsOf(junction)
      .map(([, trails]) => trails.join('+'))
      .toSorted(),
  );
  assert.deepEqual(names, [
    ['hill+main', 'main'],
    ['hill+main', 'main'],
  ]);
});

test('only a settled direction gets a way to drive', () => {
  const marked = (id, properties, arrows) =>
    buildNetwork(map([trail(id, MAIN, properties)], arrows)).trails[0].oneWay;
  const north = arrow('a', [0, 100], 0);
  const south = arrow('a', [0, 300], 180);
  assert.equal(marked('a', { direction: 'one-way' }, [north]), 'forward');
  assert.equal(marked('a', { direction: 'one-way' }, [south]), 'backward');
  assert.equal(
    marked('a', { direction: 'one-way', oneWay: true }, []),
    'forward',
  );
  assert.equal(marked('a', { direction: 'one-way' }, []), null);
  assert.equal(marked('a', { direction: 'one-way' }, [north, south]), null);
  assert.equal(marked('a', { direction: 'disputed' }, [north]), null);
  assert.equal(marked('a', { direction: 'mixed' }, [north]), null);
  assert.equal(
    marked('a', { direction: 'one-way', unconfirmed: true }, [north]),
    null,
  );
});

test('a trail drawn out and back over itself has no settled direction', () => {
  const { trails } = buildNetwork(
    map([
      trail(
        'spur',
        [
          [0, 0],
          [0, 200],
          [4, 200],
          [4, 50],
        ],
        { direction: 'one-way', oneWay: true },
      ),
    ]),
  );
  assert.equal(trails[0].oneWay, null);
});

test('reads heights and water crossings along a trail', () => {
  const stream = (y, source, name) => ({
    properties: { source, name },
    geometry: {
      type: 'LineString',
      coordinates: [
        [-50, y],
        [50, y],
      ].map(at),
    },
  });
  const { trails } = buildNetwork(
    map([trail('main', MAIN)]),
    {
      features: [
        stream(100, 'lidar', null),
        stream(110, 'usgs', 'Mill Brook'),
        stream(300, 'lidar', null),
      ],
    },
    // Climbs one meter in ten.
    ([, lat]) => (lat - 44.6) * LAT_M * 0.1,
  );
  const [{ profile, crossings }] = trails;
  assert.equal(profile.length, 41);
  assert.ok(Math.abs(profile[20] - 20 * 3.28084) < 0.1);
  assert.deepEqual(crossings, [
    { at: 100, mapped: true, name: 'Mill Brook' },
    { at: 300, mapped: false, name: null },
  ]);
});

test('has no heights where the ground was not surveyed', () => {
  const { trails } = buildNetwork(map([trail('main', MAIN)]));
  assert.equal(trails[0].profile, null);
});
