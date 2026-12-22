import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LngLat } from './geo.ts';
import { simulatedRoutes } from './simulatedRoutes.ts';

// Invented: along the equator, where a thousandth of a degree is about 111 m.
const trail = (
  id: string,
  line: LngLat[],
  properties: Partial<
    Parameters<typeof simulatedRoutes>[0][number]['properties']
  > = {},
) => ({
  properties: {
    id,
    oneWay: false,
    direction: 'unmarked' as const,
    frozenOnly: false,
    unconfirmed: false,
    ...properties,
  },
  geometry: { coordinates: line },
});
const arrow = (trailId: string, bearing: number, lon = 0.001) => ({
  properties: { trailId, bearing },
  geometry: { coordinates: [lon, 0.00005] },
});
const EAST: LngLat[] = [
  [0, 0],
  [0.002, 0],
];
const WEST = EAST.toReversed();
const oneWay = { direction: 'one-way' as const };

test('drives a one-way trail the way its arrows point', () => {
  assert.deepEqual(
    simulatedRoutes([trail('a', EAST, oneWay)], [arrow('a', 270)]),
    [{ line: WEST, oneWay: true }],
  );
  assert.deepEqual(
    simulatedRoutes([trail('a', EAST, oneWay)], [arrow('a', 90)]),
    [{ line: EAST, oneWay: true }],
  );
});

test("follows the line when the trail's own notes say one-way", () => {
  assert.deepEqual(
    simulatedRoutes([trail('a', EAST, { ...oneWay, oneWay: true })], []),
    [{ line: EAST, oneWay: true }],
  );
});

test('stays off trails with an unsettled direction', () => {
  const unsettled = [
    trail('no arrows', EAST, oneWay),
    trail('two minds', EAST, oneWay),
    trail('disputed', EAST, { direction: 'disputed' }),
    trail('mixed', EAST, { direction: 'mixed' }),
    trail('frozen', EAST, { frozenOnly: true }),
    trail('old', EAST, { unconfirmed: true }),
  ];

  assert.deepEqual(
    simulatedRoutes(unsettled, [
      arrow('two minds', 90),
      arrow('two minds', 270, 0.0015),
    ]),
    [],
  );
});

test('joins trails end to end, but never into a one-way from the wrong end', () => {
  const first = trail('first', EAST);
  const second: LngLat[] = [
    [0.002, 0],
    [0.004, 0],
  ];

  assert.deepEqual(
    simulatedRoutes(
      [first, trail('second', second, oneWay)],
      [arrow('second', 90, 0.003)],
    ),
    [{ line: [...EAST, ...second], oneWay: true }],
  );

  const [route] = simulatedRoutes(
    [first, trail('second', second, oneWay)],
    [arrow('second', 270, 0.003)],
  );

  // The only way through is west, starting on the one-way trail.
  assert.deepEqual(route, {
    line: [...second.toReversed(), ...WEST],
    oneWay: true,
  });
});
