import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flatLook, reliefLook, trailLayers } from './mapStyle.ts';
import { arrowsOfSettled } from './reliefScene.ts';

const looks = [
  flatLook(false, false),
  flatLook(false, true),
  flatLook(true, false),
  flatLook(true, true),
  reliefLook(false),
  reliefLook(true),
];

test('every map draws arrows only where settled, and ? where it is not', () => {
  looks.forEach((look) => {
    const layers = trailLayers({ look });

    const filterOf = (wanted: string) => {
      const layer = layers.find(({ id }) => id === wanted);

      return layer && 'filter' in layer ? layer.filter : undefined;
    };

    assert.deepEqual(filterOf('trail-one-way'), [
      'all',
      ['==', ['get', 'oneWay'], true],
      ['==', ['get', 'mark'], 'one-way'],
    ]);
    assert.deepEqual(filterOf('trail-unconfirmed'), [
      '==',
      ['get', 'mark'],
      'unconfirmed',
    ]);
  });
});

test('arrows of unsettled or unknown trails are left out', () => {
  const arrow = (trailId: string) => ({
    type: 'Feature' as const,
    properties: { trailId },
    geometry: { type: 'Point' as const, coordinates: [0, 0] },
  });
  const settled = arrowsOfSettled(
    {
      type: 'FeatureCollection',
      features: ['settled', 'disputed', 'gone'].map(arrow),
    },
    [
      { id: 'settled', oneWay: 'forward' },
      { id: 'disputed', oneWay: null },
    ],
  );
  assert.deepEqual(
    settled.features.map(({ properties }) => properties.trailId),
    ['settled'],
  );
});
