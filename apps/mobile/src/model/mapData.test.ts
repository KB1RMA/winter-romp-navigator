import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapPack } from '@romp/shared';
import { toMapData } from './mapData.ts';

const fallback: [number, number, number, number] = [1, 2, 3, 4];

test('without a pack there is nothing to drive by', () => {
  const data = toMapData(null, fallback);
  assert.equal(data.builtAt, null);
  assert.deepEqual(data.network.trails, []);
  assert.deepEqual(data.settledArrows.features, []);
  assert.deepEqual(data.trailBounds, fallback);
});

test('fits the trails that are still there, not those only on old maps', () => {
  const trail = (id: string, unconfirmed: boolean, at: number) => ({
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: [
        [at, at],
        [at + 1, at + 1],
      ],
    },
    properties: { id, unconfirmed, direction: 'unmarked' },
  });
  const pack = {
    builtAt: 5,
    trails: {
      type: 'FeatureCollection',
      features: [trail('a', false, 10), trail('b', true, 50)],
    },
  } as unknown as MapPack;
  assert.deepEqual(toMapData(pack, fallback).trailBounds, [10, 10, 11, 11]);
});
