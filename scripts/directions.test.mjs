import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankDirections, settleDirections } from './directions.mjs';
import { mergeMaps } from './merge.mjs';
import { buildNetwork } from './network.mjs';

const SOUTH = [-69.465, 44.61];
const NORTH = [-69.465, 44.612];
const trails = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'a',
      properties: {
        id: 'a',
        name: 'A',
        notes: '',
        oneWay: false,
        difficulty: null,
      },
      geometry: { type: 'LineString', coordinates: [SOUTH, NORTH] },
    },
  ],
};
// The older map says south.
const older = {
  features: [
    {
      type: 'Feature',
      properties: { bearing: 180 },
      geometry: { type: 'Point', coordinates: [-69.465, 44.611] },
    },
  ],
};

const build = (way) => {
  const map = mergeMaps(
    {
      trails: settleDirections(trails, { a: { way, from: SOUTH, to: NORTH } }),
      places: { features: [] },
    },
    older,
  );
  const [trail] = map.trails.features;

  return {
    direction: trail.properties.direction,
    from: trail.geometry.coordinates[0],
    oneWay: buildNetwork(map).trails[0].oneWay,
    arrows: map.arrows.features.length,
  };
};

test('a listed direction wins over the arrows on the older map', () => {
  assert.deepEqual(build('drawn'), {
    direction: 'one-way',
    from: SOUTH,
    oneWay: 'forward',
    arrows: 0,
  });
  assert.deepEqual(build('reverse'), {
    direction: 'one-way',
    from: NORTH,
    oneWay: 'forward',
    arrows: 0,
  });
});

test('two-way and unconfirmed trails get no arrow', () => {
  assert.deepEqual(build('two-way'), {
    direction: 'unmarked',
    from: SOUTH,
    oneWay: null,
    arrows: 0,
  });
  assert.deepEqual(build('unconfirmed'), {
    direction: 'disputed',
    from: SOUTH,
    oneWay: null,
    arrows: 0,
  });
});

const entry = { way: 'drawn', from: SOUTH, to: NORTH };

const refuses = (directions, reason, on = trails) => {
  assert.throws(() => settleDirections(on, directions), reason);
};

const changed = (change) => ({
  ...trails,
  features: trails.features.map((trail) => ({ ...trail, ...change(trail) })),
});

test('refuses a list that does not match the map', () => {
  refuses({}, /a is not listed/);
  refuses({ a: entry, b: entry }, /b is not on the map/);
  refuses({ a: { ...entry, way: 'north' } }, /"north"/);
  refuses({ a: { way: 'drawn' } }, /needs "from" and "to"/);
});

test('refuses a line that changed since it was listed', () => {
  refuses(
    { a: entry },
    /a is now drawn the other way/,
    changed(({ geometry }) => ({
      geometry: {
        ...geometry,
        coordinates: geometry.coordinates.toReversed(),
      },
    })),
  );
  // As when two pieces of one trail trade places in a new export.
  refuses({ a: { ...entry, to: [-69.466, 44.612] } }, /a different line/);
});

test('refuses to combine the list with a reversing note', () => {
  refuses(
    { a: entry },
    /one-way reverse/,
    changed(({ properties }) => ({
      properties: { ...properties, notes: 'one-way reverse' },
    })),
  );
});

test('a new list matches the map and settles nothing', () => {
  const { features } = settleDirections(trails, blankDirections(trails));
  assert.equal(features[0].properties.direction, 'disputed');
  assert.equal(features[0].properties.oneWay, false);
});
