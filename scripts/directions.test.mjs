import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleDirections } from './directions.mjs';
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
    { trails: settleDirections(trails, { a: way }), places: { features: [] } },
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

test('refuses a list that does not match the map', () => {
  assert.throws(() => settleDirections(trails, {}), /a is not listed/);
  assert.throws(
    () => settleDirections(trails, { a: 'drawn', b: 'drawn' }),
    /b is not on the map/,
  );
  assert.throws(() => settleDirections(trails, { a: 'north' }), /"north"/);
});
