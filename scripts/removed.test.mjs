import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutRemoved } from './removed.mjs';

const trail = (id, name, unconfirmed, coordinates) => ({
  type: 'Feature',
  id,
  properties: { id, name, unconfirmed },
  geometry: { type: 'LineString', coordinates },
});
const arrow = (trailId) => ({
  type: 'Feature',
  properties: { trailId, bearing: 0 },
  geometry: { type: 'Point', coordinates: [-69.46, 44.61] },
});
const WEST = [
  [-69.47, 44.61],
  [-69.47, 44.611],
];
const EAST = [
  [-69.46, 44.61],
  [-69.46, 44.611],
];
const map = {
  trails: {
    type: 'FeatureCollection',
    features: [
      trail('older-swamp-1', 'Swamp', true, WEST),
      trail('older-swamp-2', 'Swamp', true, EAST),
      trail('ridge', 'Ridge', false, EAST),
    ],
  },
  arrows: {
    type: 'FeatureCollection',
    features: [arrow('older-swamp-1'), arrow('older-swamp-2')],
  },
};
const entry = (name, [from, to]) => ({ name, from, to });

test('leaves out only the listed trail, and its arrows', () => {
  const { trails, arrows } = withoutRemoved(map, [entry('Swamp', WEST)]);

  assert.deepEqual(
    trails.features.map(({ id }) => id),
    ['older-swamp-2', 'ridge'],
  );
  assert.deepEqual(
    arrows.features.map(({ properties }) => properties.trailId),
    ['older-swamp-2'],
  );
});

test('changes nothing without a list', () => {
  assert.deepEqual(withoutRemoved(map, []), map);
});

test('stops for a trail that is on the current map', () => {
  assert.throws(() => withoutRemoved(map, [entry('Ridge', EAST)]), /Ridge/);
});

test('stops for a line that runs somewhere else', () => {
  assert.throws(
    () => withoutRemoved(map, [entry('Swamp', [WEST[0], EAST[1]])]),
    /Swamp/,
  );
});
