import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NewReport, Report, ReportFeed } from '@romp/shared';
import { visitsTo } from './alongTrail.ts';
import type { LngLat } from './geo.ts';
import type { NetworkTrail } from './network.ts';
import {
  buildObstacles,
  findObstacle,
  mapWarnings,
  type Obstacle,
  obstacleAhead,
  obstacleName,
  suggestObstacles,
  toReported,
} from './obstacles.ts';
import {
  addReport,
  confirm,
  editReport,
  flag,
  noReports,
  photoAdded,
  removeReport,
  taskDone,
  tasks,
  type ReportState,
} from './reports.ts';
import type { Whereabouts } from './trailMatch.ts';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const LAT_M = 111_195;
const LON_M = LAT_M * Math.cos((44.6 * Math.PI) / 180);
/** Meters east and north of a made-up corner. */
const at = (x: number, y: number): LngLat => [
  -69.4 + x / LON_M,
  44.6 + y / LAT_M,
];

const trail = (
  id: string,
  line: LngLat[],
  changes: Partial<NetworkTrail> = {},
): NetworkTrail => ({
  id,
  name: id,
  notes: '',
  direction: 'unmarked',
  oneWay: null,
  frozenOnly: false,
  unconfirmed: false,
  difficulty: null,
  line,
  length: 1000,
  profile: null,
  crossings: [],
  ...changes,
});

const report = (id: string, changes: Partial<Report> = {}): Report => ({
  id,
  obstacleId: 'place:big-rock',
  condition: 'hard',
  note: '',
  photo: false,
  at: NOW,
  confirmations: 0,
  confirmedAt: null,
  flagged: false,
  ...changes,
});
const feed = (
  reports: Report[],
  obstacles: ReportFeed['obstacles'] = [],
): ReportFeed => ({ version: 1, photos: true, obstacles, reports });

const PLACES = [
  { id: 'big-rock', name: 'BIG ROCK', point: at(300, 5) },
  { id: 'old-bridge', name: 'Old Bridge', point: at(500, 0) },
  { id: 'north-parking', name: 'North Parking Area', point: at(0, 0) },
];
const [spotLon, spotLat] = at(700, 0);
const SPOT = { id: 'spot', name: '', lat: spotLat, lon: spotLon };
const newReport = (changes: Partial<NewReport> = {}): NewReport => ({
  obstacle: SPOT,
  condition: 'winch',
  note: '',
  at: NOW,
  ...changes,
});
const build = (state: Partial<ReportState>) =>
  buildObstacles(PLACES, { ...noReports, ...state });
const byId = (obstacles: Obstacle[], id: string) =>
  obstacles.find((obstacle) => obstacle.id === id);

test('offers places on the map, but not where people park, unless someone reported on it', () => {
  assert.deepEqual(
    build({}).map(({ id }) => id),
    ['place:big-rock', 'place:old-bridge'],
  );
  const reported = build({
    feed: feed([report('a', { obstacleId: 'place:north-parking' })]),
  });
  assert.equal(reported.length, 3);
});

test('lists reports newest first, wherever they came from', () => {
  const state = addReport(
    {
      ...noReports,
      feed: feed([
        report('new', { at: NOW - MIN }),
        report('old', { at: NOW - 90 * MIN }),
      ]),
    },
    'mine',
    newReport({ obstacle: { placeId: 'big-rock' }, at: NOW - 30 * MIN }),
  );
  const reports = byId(
    buildObstacles(PLACES, state),
    'place:big-rock',
  )?.reports;
  assert.deepEqual(
    reports?.map(({ id, mine, waiting }) => [id, mine, waiting]),
    [
      ['new', false, false],
      ['mine', true, true],
      ['old', false, false],
    ],
  );
});

test('shows a new spot at once, and under the obstacle the server chose later', () => {
  const added = addReport(noReports, 'mine', newReport());
  assert.equal(byId(buildObstacles(PLACES, added), 'spot')?.onMap, false);

  const [task] = tasks(added);
  assert.ok(task);
  const sent = {
    ...taskDone(added, task, 'theirs'),
    feed: feed(
      [report('mine', { obstacleId: 'theirs' })],
      [{ ...SPOT, id: 'theirs', name: 'Mud hole' }],
    ),
  };
  const obstacles = buildObstacles(PLACES, sent);
  assert.equal(byId(obstacles, 'spot'), undefined);
  assert.equal(findObstacle(obstacles, sent, 'spot')?.name, 'Mud hole');
  assert.equal(findObstacle(obstacles, sent, 'nowhere'), null);
});

test('hides a removed report, and words from a flagged one, without waiting for the server', () => {
  const start = {
    ...noReports,
    feed: feed([report('theirs', { note: 'Rude', photo: true })]),
  };
  const flagged = buildObstacles(PLACES, flag(start, 'theirs', NOW));
  const [seen] = byId(flagged, 'place:big-rock')?.reports ?? [];
  assert.deepEqual(
    [seen?.condition, seen?.note, seen?.photo, seen?.flagged],
    ['hard', '', false, true],
  );

  const own = photoAdded(addReport(noReports, 'mine', newReport()), 'mine');
  assert.equal(buildObstacles(PLACES, own).length, 3);
  assert.equal(buildObstacles(PLACES, removeReport(own, 'mine')).length, 2);
});

test('counts my own confirmation once', () => {
  const start = {
    ...noReports,
    feed: feed([report('a', { confirmations: 1, confirmedAt: NOW - 9 * MIN })]),
  };
  const confirmed = confirm(start, 'a', NOW);
  const [task] = tasks(confirmed);
  assert.ok(task);
  const first = (state: ReportState) =>
    byId(buildObstacles(PLACES, state), 'place:big-rock')?.reports[0];
  assert.equal(first(confirmed)?.confirmations, 2);
  assert.equal(first(confirmed)?.confirmedAt, NOW);
  const after = {
    ...taskDone(confirmed, task),
    feed: feed([report('a', { confirmations: 2, confirmedAt: NOW })]),
  };
  assert.equal(first(after)?.confirmations, 2);
});

test('keeps showing a new name while it waits to be sent', () => {
  const state = editReport(
    {
      ...addReport(noReports, 'mine', newReport()),
      feed: feed([report('mine', { obstacleId: 'spot' })], [SPOT]),
    },
    'mine',
    { note: 'Deep', name: 'Mud hole' },
  );
  const spot = byId(buildObstacles(PLACES, state), 'spot');
  assert.equal(spot?.name, 'Mud hole');
  assert.equal(spot.reports[0]?.note, 'Deep');
});

test('names a spot after its trail until someone names it', () => {
  const trails = [
    trail('Pine Loop', [at(0, 0), at(1000, 0)]),
    trail('Far Away', [at(0, 400), at(1000, 400)]),
  ];
  const name = (value: string, point: LngLat) =>
    obstacleName({ trails }, { name: value, point });
  assert.equal(name('', at(700, 5)), 'Spot on Pine Loop');
  assert.equal(name('Mud hole', at(700, 5)), 'Mud hole');
  assert.equal(name('', at(700, 200)), 'Unnamed spot');
});

test('repeats what the map warns about, whatever was reported', () => {
  const line = [at(0, 0), at(1000, 0)];
  const trails = [
    trail('Ice', line, { frozenOnly: true }),
    trail('Loop', line, { direction: 'one-way', oneWay: 'forward' }),
    trail('Doubt', line, { direction: 'disputed' }),
    trail('Plain', line),
    trail('Elsewhere', [at(0, 400), at(1000, 400)], { frozenOnly: true }),
  ];
  assert.deepEqual(mapWarnings({ trails }, at(300, 0)), [
    'Ice: cross only when frozen',
    'Loop: one-way',
    'Doubt: one-way in places, or direction unconfirmed',
  ]);
});

test('suggests what is close by before adding a new spot', () => {
  const obstacles = build({});

  const suggest = (x: number) => {
    const { near, likely, canAdd } = suggestObstacles(obstacles, at(x, 0));

    return [near.map(({ obstacle }) => obstacle.name), likely?.name, canAdd];
  };

  assert.deepEqual(suggest(310), [
    ['BIG ROCK', 'Old Bridge'],
    'BIG ROCK',
    false,
  ]);
  assert.deepEqual(suggest(340), [
    ['BIG ROCK', 'Old Bridge'],
    'BIG ROCK',
    true,
  ]);
  assert.deepEqual(suggest(400), [['Old Bridge', 'BIG ROCK'], undefined, true]);
  assert.deepEqual(suggest(5000), [[], undefined, true]);
});

test('sends a place by its id alone, so its name stays on the device', () => {
  const [rock] = build({});
  assert.ok(rock);
  assert.deepEqual(toReported(rock), { placeId: 'big-rock' });
});

const on = (
  x: number,
  way: 'forward' | 'backward' | null,
  trailId = 'Pine Loop',
): Whereabouts => ({
  status: 'on',
  trailId,
  at: x,
  way,
  driven: 100,
  sharing: [{ trailId, way }],
});

test('finds the next reported obstacle along the trail, and only ahead', () => {
  const network = {
    trails: [
      trail('Pine Loop', [at(0, 0), at(400, 0), at(1000, 0)]),
      trail('Far Away', [at(0, 400), at(1000, 400)]),
    ],
  };
  const obstacles = build({ feed: feed([report('a')]) });

  const ahead = (where: Whereabouts) => {
    const found = obstacleAhead(network, where, obstacles);

    return found && [found.obstacle.name, Math.round(found.distance)];
  };

  assert.deepEqual(ahead(on(100, 'forward')), ['BIG ROCK', 200]);
  assert.deepEqual(ahead(on(450, 'backward')), ['BIG ROCK', 150]);
  // At the obstacle, then past it. Nobody reported on the bridge that comes next.
  assert.deepEqual(ahead(on(310, 'forward')), ['BIG ROCK', 0]);
  assert.equal(ahead(on(330, 'forward')), null);
  // Not known which way, or on another trail, or lost.
  assert.equal(ahead(on(100, null)), null);
  assert.equal(ahead(on(100, 'forward', 'Far Away')), null);
  assert.equal(ahead({ status: 'old', ageMs: 60_000 }), null);
});

test('sees both times a trail passes the same spot', () => {
  const line = [at(0, 0), at(500, 0), at(500, 20), at(0, 20)];
  assert.deepEqual(
    visitsTo({ line }, at(250, 10), 30).map((visit) => Math.round(visit.at)),
    [250, 770],
  );
  assert.equal(visitsTo({ line }, at(250, 100), 30).length, 0);
});
