import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeMaps } from './merge.mjs';

const line = (name, coordinates, properties = {}) => ({
  type: 'Feature',
  id: name,
  properties: {
    id: name,
    name,
    notes: '',
    oneWay: false,
    difficulty: null,
    ...properties,
  },
  geometry: { type: 'LineString', coordinates },
});
const arrow = (coordinates, bearing) => ({
  type: 'Feature',
  properties: { bearing },
  geometry: { type: 'Point', coordinates },
});
const current = (...features) => ({
  trails: { features },
  places: { features: [] },
});
const older = (...features) => ({ features });

const NORTH = [
  [-69.465, 44.61],
  [-69.465, 44.612],
];
const FAR = [
  [-69.49, 44.61],
  [-69.49, 44.612],
];

test('adds difficulty and warnings from the matching older trail, keeping current names', () => {
  const { trails } = mergeMaps(
    current(line('SWAMP', NORTH)),
    older(
      line('Old swamp', NORTH, {
        color: '#B2EBF2',
        notes: 'CROSS ONLY WHEN FROZEN!',
      }),
    ),
  );
  assert.equal(trails.features.length, 1);
  const { name, frozenOnly, notes, unconfirmed } =
    trails.features[0].properties;
  assert.deepEqual(
    { name, frozenOnly, notes, unconfirmed },
    {
      name: 'SWAMP',
      frozenOnly: true,
      notes: 'CROSS ONLY WHEN FROZEN!',
      unconfirmed: false,
    },
  );
});

test('current notes win over the older map', () => {
  const { trails } = mergeMaps(
    current(line('A', NORTH, { difficulty: 'hard' })),
    older(line('A', NORTH, { color: '#0F9D58' })),
  );
  assert.equal(trails.features[0].properties.difficulty, 'hard');
});

test('keeps trails only the older map has, as unconfirmed', () => {
  const { trails } = mergeMaps(
    current(line('A', NORTH)),
    older(line('LOOP', FAR, { color: '#0F9D58' })),
  );
  assert.deepEqual(
    trails.features.map(({ properties }) => [
      properties.name,
      properties.unconfirmed,
    ]),
    [
      ['A', false],
      ['LOOP', true],
    ],
  );
});

test('snaps arrows to the trail and turns them along it', () => {
  // Marked southwest beside a north-south trail, so the way through is south.
  const { arrows, trails } = mergeMaps(
    current(line('A', NORTH)),
    older(arrow([-69.46508, 44.611], 225)),
  );
  assert.deepEqual(arrows.features[0].properties, {
    trailId: 'A',
    bearing: 180,
  });
  assert.ok(
    Math.abs(arrows.features[0].geometry.coordinates[0] + 69.465) < 1e-6,
  );
  assert.equal(trails.features[0].properties.direction, 'one-way');
});

test('opposing arrows make a trail mixed, and stray arrows are reported', () => {
  const { trails, unplacedArrows } = mergeMaps(
    current(line('A', NORTH)),
    older(
      arrow([-69.465, 44.6105], 0),
      arrow([-69.465, 44.6115], 180),
      arrow([-69.48, 44.61], 0),
    ),
  );
  assert.equal(trails.features[0].properties.direction, 'mixed');
  assert.deepEqual(unplacedArrows, [[-69.48, 44.61]]);
});

test('arrows that a drive contradicts are disputed and not drawn', () => {
  const drive = (coordinates) => ({ features: [line('drive', coordinates)] });
  const merge = (drives) =>
    mergeMaps(
      current(line('A', NORTH)),
      older(arrow([-69.465, 44.611], 0)),
      drives,
    );
  const against = merge(drive(NORTH.toReversed()));
  assert.equal(against.trails.features[0].properties.direction, 'disputed');
  assert.equal(against.arrows.features.length, 0);
  const along = merge(drive(NORTH));
  assert.equal(along.trails.features[0].properties.direction, 'one-way');
  assert.equal(along.arrows.features.length, 1);
});

test('driving well along a trail against its arrows disputes it, away from the arrow too', () => {
  const direction = (from, to, ...others) =>
    mergeMaps(
      current(line('A', NORTH), ...others),
      // Near the south end; the drives stay at the north end.
      older(arrow([-69.465, 44.6102], 0)),
      {
        features: [
          line('drive', [
            [-69.465, from],
            [-69.465, to],
          ]),
        ],
      },
    ).trails.features[0].properties.direction;
  assert.equal(direction(44.6119, 44.6115), 'disputed');
  assert.equal(direction(44.6115, 44.6119), 'one-way');
  // About 11 m: turning around, or clipping the end.
  assert.equal(direction(44.6119, 44.6118), 'one-way');
  // On ground two trails share, either could be the one driven.
  assert.equal(direction(44.6119, 44.6115, line('B', NORTH)), 'one-way');
});

test('a warned stretch of a longer trail keeps its own entry, on the current line', () => {
  const stretch = [
    [-69.46505, 44.6108],
    [-69.46505, 44.6112],
  ];
  const merge = (color) =>
    mergeMaps(
      current(line('A', NORTH)),
      older(
        line('A', NORTH, { color: '#0F9D58' }),
        line('Pond', stretch, { color, notes: 'CROSS ONLY WHEN FROZEN!' }),
        arrow([-69.465, 44.611], 0),
      ),
    ).trails.features;
  const [trail, pond] = merge('#B2EBF2');
  assert.equal(trail.properties.frozenOnly, false);
  // The arrow stays with the trail.
  assert.equal(trail.properties.direction, 'one-way');
  assert.equal(pond.properties.name, 'Pond');
  assert.equal(pond.properties.frozenOnly, true);
  assert.equal(pond.properties.unconfirmed, false);
  // On a one-way trail, so it is one-way too.
  assert.equal(pond.properties.partOf, 'A');
  assert.equal(pond.properties.direction, 'one-way');
  assert.equal(pond.properties.oneWay, true);
  assert.ok(
    pond.geometry.coordinates.every(([lon]) => Math.abs(lon + 69.465) < 1e-6),
  );
  assert.equal(merge('#FF5252')[1].properties.difficulty, 'hard');
  // An easy stretch is no warning.
  assert.equal(merge('#0F9D58').length, 1);
});

test('a warning the current map already shows is not repeated', () => {
  const { trails } = mergeMaps(
    current(line('Pond', NORTH)),
    older(line('Pond', NORTH, { color: '#B2EBF2' })),
  );
  assert.equal(trails.features.length, 1);
});

const shift = (coordinates, degrees) =>
  coordinates.map(([lon, lat]) => [lon + degrees, lat]);
const between = (from, to) => [
  [-69.465, from],
  [-69.465, to],
];
const HARD = { color: '#FF5252' };
const partsOf = ({ trails }) =>
  trails.features.filter(({ properties }) => properties.partOf);
const hostsOf = (merged) =>
  partsOf(merged).map(({ properties }) => properties.partOf);

test('a stretch goes to the closest trail, whichever is listed first', () => {
  const [a, b] = [
    line('A', NORTH),
    // About 11 m away, with a warning of its own.
    line('B', shift(NORTH, 0.00014), { difficulty: 'hard' }),
  ];
  const hill = older(line('Hill', between(44.6108, 44.6112), HARD));
  assert.deepEqual(hostsOf(mergeMaps(current(a, b), hill)), ['A']);
  assert.deepEqual(hostsOf(mergeMaps(current(b, a), hill)), ['A']);
});

test('a warning stays on what no warned trail covers', () => {
  const merged = mergeMaps(
    current(
      line('Warned', between(44.61, 44.6113), { difficulty: 'hard' }),
      line('Easy', between(44.6113, 44.613)),
    ),
    older(line('Hill', between(44.61, 44.612), HARD)),
  );
  assert.deepEqual(hostsOf(merged), ['Easy']);
});

test('a part covers only ground that is still on the map', () => {
  const [part] = partsOf(
    mergeMaps(
      current(line('A', NORTH)),
      older(line('Hill', between(44.611, 44.613), HARD)),
    ),
  );
  const lats = part.geometry.coordinates.map(([, lat]) => lat);
  assert.ok(Math.max(...lats) <= 44.612 + 1e-9);
  assert.ok(Math.min(...lats) < 44.6111);
});

test('a part runs the way its trail does', () => {
  const partOn = (properties, ...arrows) =>
    partsOf(
      mergeMaps(
        current(line('A', NORTH, properties)),
        // Drawn north to south, against the trail.
        older(line('Hill', between(44.6112, 44.6108), HARD), ...arrows),
      ),
    )[0];
  const runsNorth = ({ geometry: { coordinates } }) =>
    coordinates.at(-1)[1] > coordinates[0][1];
  const drawn = partOn({ oneWay: true });
  assert.equal(drawn.properties.oneWay, true);
  assert.equal(runsNorth(drawn), true);
  const against = partOn({}, arrow([-69.465, 44.611], 180));
  assert.equal(against.properties.oneWay, true);
  assert.equal(runsNorth(against), false);
  const unsettled = partOn({ direction: 'disputed' });
  assert.equal(unsettled.properties.direction, 'disputed');
  assert.equal(unsettled.properties.oneWay, false);
  assert.equal(partOn({}).properties.direction, 'unmarked');
});

test('a stretch with a trail of its own on the same ground is not repeated', () => {
  const hill = between(44.6108, 44.6112);
  const merged = mergeMaps(
    current(line('A', NORTH), line('Hill', hill)),
    older(line('Hill', hill, HARD)),
  );
  assert.deepEqual(hostsOf(merged), []);
});
