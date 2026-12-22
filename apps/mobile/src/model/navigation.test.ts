import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNetwork } from '../../../../scripts/network.mjs';
import type { LngLat } from './geo.ts';
import { type Ahead, lookAhead } from './lookAhead.ts';
import type { Network, NetworkTrail } from './network.ts';
import {
  describePractice,
  drivePractice,
  isAway,
  type Practice,
  practiceFix,
  practicePlace,
  startPractice,
  turnAround,
} from './practice.ts';
import {
  bearingBetween,
  type Fix,
  matchFix,
  type MatchState,
  startMatching,
  whereabouts,
} from './trailMatch.ts';

type Point = [x: number, y: number];

const LAT_M = 111_195;
const LON_M = LAT_M * Math.cos((44.6 * Math.PI) / 180);
/** Meters east and north of a made-up corner. */
const place = ([x, y]: Point): LngLat => [-69.4 + x / LON_M, 44.6 + y / LAT_M];

const trail = (
  id: string,
  points: Point[],
  properties: Partial<NetworkTrail> & { oneWayNote?: boolean } = {},
) => {
  const { oneWayNote = false, ...rest } = properties;

  return {
    type: 'Feature',
    id,
    properties: {
      id,
      name: id,
      notes: '',
      direction: oneWayNote ? 'one-way' : 'unmarked',
      frozenOnly: false,
      unconfirmed: false,
      difficulty: null,
      ...rest,
      oneWay: oneWayNote,
    },
    geometry: { type: 'LineString', coordinates: points.map(place) },
  };
};

const network = (
  trails: ReturnType<typeof trail>[],
  elevationAt?: (point: LngLat) => number | null,
  streams: unknown[] = [],
) =>
  buildNetwork(
    { trails: { features: trails }, arrows: { features: [] } },
    { features: streams },
    elevationAt,
  );

/** The same "random" numbers every run. */
const noise = (index: number) => {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;

  return (value - Math.floor(value)) * 2 - 1;
};

const START = 1_800_000_000_000;

/** One position a second along these points, with GPS error that drifts the way real error does. */
const drive = (
  points: Point[],
  {
    speed = 4,
    accuracy = 5,
    error = accuracy * 0.6,
    from = START,
    headings = true,
  }: {
    speed?: number;
    accuracy?: number;
    error?: number;
    from?: number;
    headings?: boolean;
  } = {},
): Fix[] =>
  points.slice(1).flatMap((to, leg) => {
    const start = points[leg] ?? to;
    const length = Math.hypot(to[0] - start[0], to[1] - start[1]);
    const before = points
      .slice(1, leg + 1)
      .reduce(
        (sum, point, index) =>
          sum +
          Math.ceil(
            Math.hypot(
              point[0] - (points[index]?.[0] ?? 0),
              point[1] - (points[index]?.[1] ?? 0),
            ) / speed,
          ),
        0,
      );

    return Array.from({ length: Math.ceil(length / speed) }, (_, step) => {
      const second = before + step;
      const share = (step * speed) / length;
      const [lon, lat] = place([
        start[0] +
          (to[0] - start[0]) * share +
          Math.sin(second / 11) * error * 0.7 +
          noise(second) * error * 0.3,
        start[1] +
          (to[1] - start[1]) * share +
          Math.cos(second / 13) * error * 0.7 +
          noise(second + 5000) * error * 0.3,
      ]);

      return {
        lon,
        lat,
        accuracy,
        heading: headings
          ? (bearingBetween(place(start), place(to)) +
              noise(second + 9000) * 10 +
              360) %
            360
          : null,
        speed: headings ? speed : null,
        at: from + second * 1000,
      };
    });
  });

const follow = (map: Network, fixes: Fix[], start = startMatching(map)) =>
  fixes.reduce<MatchState[]>(
    (states, fix) => [...states, matchFix(map, states.at(-1) ?? start, fix)],
    [],
  );

const see = (state: MatchState | undefined) => {
  assert.ok(state?.fix);

  return whereabouts(state, state.fix.at);
};

const label = (state: MatchState) => {
  const where = see(state);

  return where.status === 'on' ? where.trailId : where.status;
};

/** Labels in the order they appeared, without repeats. */
const story = (states: MatchState[]) =>
  states
    .map(label)
    .filter((name, index, all) => index === 0 || name !== all[index - 1]);

const aheadOf = (map: Network, state: MatchState | undefined): Ahead => {
  const ahead = lookAhead(map, see(state));
  assert.ok(ahead);

  return ahead;
};

const MAIN: Point[] = [
  [0, 0],
  [0, 600],
];

test('names the trail being driven, and which way', () => {
  const map = network([trail('main', MAIN)]);
  const north = see(follow(map, drive(MAIN)).at(-1));
  assert.ok(north.status === 'on');
  assert.equal(north.way, 'forward');
  const south = see(follow(map, drive(MAIN.toReversed())).at(-1));
  assert.ok(south.status === 'on');
  assert.equal(south.way, 'backward');
});

test('works out the way from movement when the device gives no heading', () => {
  const map = network([trail('main', MAIN)]);
  const where = see(
    follow(map, drive(MAIN.toReversed(), { headings: false })).at(-1),
  );
  assert.ok(where.status === 'on');
  assert.equal(where.way, 'backward');
});

test('does not flicker onto a trail that crosses', () => {
  const map = network([
    trail('main', MAIN),
    trail('cross', [
      [-300, 300],
      [300, 300],
    ]),
    trail('slant', [
      [-100, 100],
      [100, 500],
    ]),
  ]);
  assert.deepEqual(story(follow(map, drive(MAIN, { accuracy: 10 }))), ['main']);
});

test('tells two nearby trails apart when the GPS is good enough', () => {
  const map = network([
    trail('west', MAIN),
    trail('east', [
      [22, 0],
      [22, 600],
    ]),
  ]);
  const states = follow(
    map,
    drive([
      [22, 50],
      [22, 550],
    ]),
  );
  assert.deepEqual(new Set(states.slice(5).map(label)), new Set(['east']));
});

test('says it is not sure between two nearby trails when the GPS is poor', () => {
  const map = network([
    trail('west', MAIN),
    trail('east', [
      [16, 0],
      [16, 600],
    ]),
  ]);
  const states = follow(
    map,
    // Halfway between them.
    drive(
      [
        [8, 0],
        [8, 600],
      ],
      { accuracy: 25, error: 3 },
    ),
  );
  states.forEach((state) => {
    const where = see(state);
    assert.ok(where.status === 'unsure');
    assert.deepEqual(where.maybe.toSorted(), ['east', 'west']);
    assert.equal(lookAhead(map, where), null);
  });
});

test('says nothing about the trail when the position is very inaccurate', () => {
  const map = network([trail('main', MAIN)]);
  const good = follow(map, drive(MAIN.slice(0, 2)).slice(0, 40));
  const last = good.at(-1);
  assert.ok(last?.fix);
  const bad = matchFix(map, last, {
    ...last.fix,
    accuracy: 90,
    at: last.fix.at + 1000,
  });
  const where = see(bad);
  assert.ok(where.status === 'unsure');
  assert.equal(where.reason, 'accuracy');
  const unknown = matchFix(map, last, {
    ...last.fix,
    accuracy: null,
    at: last.fix.at + 1000,
  });
  assert.equal(see(unknown).status, 'unsure');
});

test('never shows an old position as current', () => {
  const map = network([trail('main', MAIN)]);
  const last = follow(map, drive(MAIN)).at(-1);
  assert.ok(last?.fix);
  const later = whereabouts(last, last.fix.at + 30_000);
  assert.deepEqual(later, { status: 'old', ageMs: 30_000 });
  assert.equal(lookAhead(map, later), null);
  assert.equal(whereabouts(startMatching(map), START).status, 'waiting');
});

test('ignores positions that arrive out of order', () => {
  const map = network([trail('main', MAIN)]);
  const last = follow(map, drive(MAIN)).at(-1);
  assert.ok(last?.fix);
  assert.equal(
    matchFix(map, last, { ...last.fix, lat: 44, at: last.fix.at - 1 }),
    last,
  );
});

test('standing still changes nothing, however long the GPS wanders', () => {
  const map = network([
    trail('main', MAIN),
    trail('near', [
      [25, 0],
      [25, 600],
    ]),
  ]);
  const arrived = follow(
    map,
    drive([
      [0, 0],
      [0, 300],
    ]),
  ).at(-1);
  assert.ok(arrived?.fix);
  const { at } = arrived.fix;
  const parked = Array.from({ length: 600 }, (_, second): Fix => {
    const [lon, lat] = place([
      // Drifts a third of the way to the other trail.
      8 + noise(second) * 5,
      300 + noise(second + 700) * 8,
    ]);

    return {
      lon,
      lat,
      accuracy: 10,
      heading: (noise(second) + 1) * 180,
      speed: 0,
      at: at + (second + 1) * 1000,
    };
  });
  const states = follow(map, parked, arrived);
  assert.deepEqual(story(states), ['main']);
  states.forEach((state) => {
    const where = see(state);
    assert.ok(where.status === 'on');
    assert.equal(where.way, 'forward');
  });
});

test('says so when the truck leaves the trail, and when it comes back', () => {
  const map = network([trail('main', MAIN)]);
  const path: Point[] = [
    [0, 0],
    [0, 200],
    [120, 200],
    [120, 400],
    [0, 400],
    [0, 600],
  ];
  const labels = story(follow(map, drive(path))).filter(
    (name) => name !== 'unsure',
  );
  assert.deepEqual(labels, ['main', 'off', 'main']);
});

const FORK = [
  trail('main', MAIN),
  trail('left', [
    [0, 300],
    [-300, 450],
  ]),
  trail('right', [
    [0, 300],
    [300, 300],
  ]),
];

test('follows a turn onto another trail', () => {
  const states = follow(
    network(FORK),
    drive([
      [0, 0],
      [0, 300],
      [300, 300],
    ]),
  );
  assert.deepEqual(
    story(states).filter((name) => name !== 'unsure'),
    ['main', 'right'],
  );
});

test('lists the next junction, how far it is and what leaves it', () => {
  const map = network(FORK);
  const { junctions, end } = aheadOf(
    map,
    follow(
      map,
      drive([
        [0, 0],
        [0, 200],
      ]),
    ).at(-1),
  );
  const [next] = junctions;
  assert.ok(next && Math.abs(next.distance - 100) < 15);
  assert.deepEqual(
    next.turns.map(({ side, stays, trails }) => [
      side,
      stays,
      trails.map(({ name }) => name),
    ]),
    [
      ['left', false, ['left']],
      ['ahead', true, ['main']],
      ['right', false, ['right']],
    ],
  );
  assert.ok(end !== null && Math.abs(end - 400) < 15);
  // From the other end, left and right swap.
  const { junctions: back } = aheadOf(
    map,
    follow(
      map,
      drive([
        [0, 600],
        [0, 400],
      ]),
    ).at(-1),
  );
  assert.deepEqual(
    back[0]?.turns.map(({ side, trails }) => [side, trails[0]?.name]),
    [
      ['left', 'right'],
      ['ahead', 'main'],
      ['right', 'left'],
    ],
  );
});

test('uses the longer name where trails share ground, and keeps the other', () => {
  const map = network([
    trail('main', MAIN),
    trail('hill', [
      [2, 200],
      [2, 400],
    ]),
  ]);
  const states = follow(map, drive(MAIN));
  assert.deepEqual(story(states), ['main']);
  assert.deepEqual(
    aheadOf(map, states[75]).alsoNamed.map(({ name }) => name),
    ['hill'],
  );
  assert.deepEqual(aheadOf(map, states[20]).junctions, []);
});

test('warns about driving a one-way trail the wrong way', () => {
  const map = network([trail('main', MAIN, { oneWayNote: true })]);
  const directions = (points: Point[]) =>
    follow(map, drive(points)).map((state) => lookAhead(map, see(state)));
  assert.equal(directions(MAIN).at(-1)?.direction, 'allowed');
  const wrong = directions(MAIN.toReversed());
  assert.equal(wrong[0]?.direction, 'one-way');
  // Within about 30 m.
  assert.ok(wrong.slice(9).every((ahead) => ahead?.direction === 'against'));
});

test('backing up a few meters is not driving the wrong way', () => {
  const map = network([trail('main', MAIN, { oneWayNote: true })]);
  const states = follow(
    map,
    drive(
      [
        [0, 0],
        [0, 200],
        [0, 188],
        [0, 400],
      ],
      { speed: 2 },
    ),
  );
  assert.ok(
    states
      .slice(10)
      .every((state) => aheadOf(map, state).direction === 'allowed'),
  );
});

test('never shows a doubtful direction as settled', () => {
  const cases: Partial<NetworkTrail>[] = [
    { direction: 'disputed' },
    { direction: 'mixed' },
    { direction: 'one-way', unconfirmed: true },
    // One-way, but with no arrow to say which way.
    { direction: 'one-way' },
  ];
  cases.forEach((properties) => {
    const map = network([trail('main', MAIN, properties)]);
    [MAIN, MAIN.toReversed()].forEach((points) => {
      follow(map, drive(points)).forEach((state) => {
        assert.equal(aheadOf(map, state).direction, 'unconfirmed');
      });
    });
  });
  const unmarked = network([trail('main', MAIN)]);
  assert.equal(
    aheadOf(unmarked, follow(unmarked, drive(MAIN)).at(-1)).direction,
    'unmarked',
  );
});

test('a disputed name on the same ground makes the direction unconfirmed', () => {
  const map = network([
    trail('main', MAIN, { oneWayNote: true }),
    trail(
      'hill',
      [
        [2, 100],
        [2, 500],
      ],
      { direction: 'disputed' },
    ),
  ]);
  const states = follow(map, drive(MAIN.toReversed()));
  assert.equal(aheadOf(map, states[75]).direction, 'unconfirmed');
});

test('marks a turn onto a one-way trail that comes the other way', () => {
  const side = (points: Point[], properties: Parameters<typeof trail>[2]) => {
    const map = network([
      trail('main', MAIN),
      trail('side', points, properties),
    ]);

    return aheadOf(
      map,
      follow(
        map,
        drive([
          [0, 0],
          [0, 200],
        ]),
      ).at(-1),
    ).junctions[0]?.turns.find(({ trails }) => trails[0]?.name === 'side')
      ?.direction;
  };

  const out: Point[] = [
    [0, 300],
    [300, 300],
  ];
  assert.equal(side(out, { oneWayNote: true }), 'allowed');
  assert.equal(side(out.toReversed(), { oneWayNote: true }), 'against');
  assert.equal(side(out, { direction: 'disputed' }), 'unconfirmed');
  assert.equal(side(out, {}), 'unmarked');
});

test('gives the grade, water and frozen-only warning ahead', () => {
  const map = network(
    [trail('main', MAIN, { frozenOnly: true })],
    // Flat, then one meter up in ten from 300 m on.
    ([, lat]) => Math.max(0, (lat - 44.6) * LAT_M - 300) * 0.1,
    [
      {
        properties: { source: 'lidar', name: null },
        geometry: {
          type: 'LineString',
          coordinates: [place([-50, 350]), place([50, 350])],
        },
      },
    ],
  );
  const ahead = aheadOf(
    map,
    follow(
      map,
      drive([
        [0, 0],
        [0, 200],
      ]),
    ).at(-1),
  );
  assert.equal(ahead.frozenOnly, true);
  assert.equal(ahead.grade?.percent, 10);
  assert.ok(ahead.grade.distance > 80 && ahead.grade.distance < 130);
  assert.equal(ahead.crossing?.mapped, false);
  assert.ok(Math.abs(ahead.crossing.distance - 150) < 15);
  const down = aheadOf(
    map,
    follow(
      map,
      drive([
        [0, 600],
        [0, 500],
      ]),
    ).at(-1),
  );
  assert.equal(down.grade?.percent, -10);
});

/** A practice drive, second by second. */
const practiceRun = (map: Network, start: Practice, seconds: number) =>
  Array.from({ length: seconds }).reduce<Practice[]>(
    (states) => [...states, drivePractice(map, states.at(-1) ?? start)],
    [start],
  );

const followPractice = (map: Network, states: Practice[]) =>
  states
    .map((state, second) => practiceFix(map, state, START + second * 1000))
    .filter((fix) => fix !== null)
    .reduce((state, fix) => matchFix(map, state, fix), startMatching(map));

const begin = (map: Network, trailId: string) => {
  const start = startPractice(map, trailId);
  assert.ok(start);

  return start;
};

/** A one-way trail over a steep hill, then a way on, and a trail that may not be entered. */
const practiceMap = network(
  [
    trail(
      'one',
      [
        [0, 0],
        [400, 0],
      ],
      { oneWayNote: true, difficulty: 'moderate' },
    ),
    trail('two', [
      [400, 0],
      [400, 300],
    ]),
    trail(
      'wrong',
      [
        [800, 0],
        [400, 0],
      ],
      { oneWayNote: true },
    ),
  ],
  // Up 15 m between 150 and 230 m along, then level.
  ([lon]) =>
    Math.min(15, Math.max(0, ((lon + 69.4) * LON_M - 150) * 0.19)) / 0.3048,
);

test('a practice drive goes on at a junction, never against a one-way trail', () => {
  const places = practiceRun(practiceMap, begin(practiceMap, 'one'), 900).map(
    practicePlace,
  );

  assert.ok(places.some((place) => place?.trailId === 'two'));
  assert.ok(places.every((place) => place?.trailId !== 'wrong'));
  assert.ok(
    places.every(
      (place) => place?.trailId !== 'one' || place.way === 'forward',
    ),
  );
});

test('a practice bunch crawls, gets stuck on the hill and waits in line', () => {
  const states = practiceRun(practiceMap, begin(practiceMap, 'one'), 600);
  const trucks = states.flatMap((state) => state.trucks);
  const statuses = states.map((state) => describePractice(state).status);

  assert.ok(trucks.every(({ speed }) => speed <= 2.7));
  assert.ok(trucks.some(({ moves }) => moves.length > 0));
  assert.ok(statuses.includes('waiting'));
  assert.ok((states[0]?.trucks.length ?? 0) >= 3);
  assert.ok(
    states.every((state) =>
      state.trucks.every(({ at }, index) => {
        const ahead = state.trucks[index - 1];

        return !ahead || ahead.at - at > 3;
      }),
    ),
  );
});

test('a stuck bunch keeps its trail and direction, and warns after turning around', () => {
  const there = practiceRun(practiceMap, begin(practiceMap, 'one'), 200);
  const [last = begin(practiceMap, 'one')] = there.slice(-1);
  const back = practiceRun(practiceMap, turnAround(last), 60);
  const direction = (states: Practice[]) =>
    lookAhead(
      practiceMap,
      whereabouts(
        followPractice(practiceMap, states),
        START + (states.length - 1) * 1000,
      ),
    )?.direction;

  assert.equal(direction(there), 'allowed');
  assert.equal(direction([...there, ...back.slice(1)]), 'against');
});

test('sliding back down a hill does not turn the view around', () => {
  const map = network([
    trail('hill', [
      [0, 0],
      [400, 0],
    ]),
  ]);
  const up = drive(
    [
      [0, 0],
      [100, 0],
    ],
    { speed: 2, error: 0 },
  );
  const down = drive(
    [
      [100, 0],
      [91, 0],
    ],
    { speed: 3, error: 0, from: START + 51_000 },
  );
  const facing = [...up, ...down].reduce(
    (state, fix) => matchFix(map, state, fix),
    startMatching(map),
  ).facing.bearing;

  assert.ok(facing !== null && Math.abs(facing - 90) < 25);
});

test('a practice drive stops at the end of a one-way trail that leads nowhere', () => {
  const map = network([
    trail(
      'alone',
      [
        [0, 0],
        [200, 0],
      ],
      { oneWayNote: true },
    ),
  ]);
  const [last] = practiceRun(map, begin(map, 'unknown'), 400).slice(-1);

  assert.ok(last);
  assert.equal(last.finished, true);
  assert.equal(practicePlace(last)?.way, 'forward');
});

test('a practice drive is offered only far from the trails', () => {
  assert.equal(isAway(practiceMap, place([500, 500])), false);
  assert.equal(isAway(practiceMap, place([9000, 0])), true);
});
