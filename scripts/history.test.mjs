import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trailHistory } from './history.mjs';

const trail = (name, lon, from = 44.61, to = 44.614) => ({
  type: 'Feature',
  properties: { name },
  geometry: {
    type: 'LineString',
    coordinates: [
      [lon, from],
      [lon, to],
    ],
  },
});
const changes = ({ trails }) =>
  trails.features.map(({ properties }) => [properties.name, properties.change]);

test('marks new, dropped, rerouted, renamed and unchanged trails', () => {
  const [first, second] = trailHistory([
    {
      year: 2022,
      trails: [
        trail('SWAMP', -69.46),
        trail('OLD NAME', -69.47),
        trail('GONE', -69.48),
        trail('MOVED', -69.49, 44.61, 44.613),
      ],
    },
    {
      year: 2023,
      trails: [
        trail('Swamp', -69.46),
        trail('NEW NAME', -69.47),
        trail('MOVED', -69.49, 44.611, 44.614),
        trail('ADDED', -69.5),
      ],
    },
  ]);
  assert.deepEqual(
    new Set(changes(first).map(([, change]) => change)),
    new Set(['same']),
  );
  assert.equal(first.comparedTo, null);
  assert.equal(second.comparedTo, 2022);
  assert.deepEqual(changes(second), [
    ['Swamp', 'same'],
    ['NEW NAME', 'renamed'],
    ['MOVED', 'rerouted'],
    ['ADDED', 'new'],
    ['GONE', 'dropped'],
  ]);
  assert.equal(second.trails.features[1].properties.was, 'OLD NAME');
});

test('a named stretch of a longer trail is split off, not renamed', () => {
  const [, second] = trailHistory([
    { year: 2022, trails: [trail('RIDGE', -69.46, 44.61, 44.62)] },
    {
      year: 2023,
      trails: [
        trail('RIDGE', -69.46, 44.61, 44.62),
        trail('DICKEY', -69.46, 44.612, 44.615),
      ],
    },
  ]);
  assert.deepEqual(changes(second), [
    ['RIDGE', 'same'],
    ['DICKEY', 'split'],
  ]);
});
