import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addGpsEntry,
  describeGps,
  emptyGpsStats,
  type GpsEntry,
  type GpsFix,
  toGpsCsv,
} from './gpsStats.ts';

const start = 1_700_000_000_000;

const fixAt = (seconds: number, changes: Partial<GpsFix> = {}): GpsFix => ({
  kind: 'fix',
  at: start + seconds * 1_000,
  seenAt: start + seconds * 1_000,
  lat: 44.6,
  lon: -69.4,
  accuracy: 8,
  speed: 4,
  heading: 212.4,
  altitude: 90,
  altitudeAccuracy: 12,
  simulated: false,
  ...changes,
});

const linesFor = (
  entries: GpsEntry[],
  seconds: number,
  changes: Partial<Parameters<typeof describeGps>[1]> = {},
) =>
  describeGps(entries.reduce(addGpsEntry, emptyGpsStats), {
    now: start + seconds * 1_000,
    precision: 'precise',
    sharing: true,
    place: { title: 'Weak GPS', detail: 'Too inaccurate to tell the trail' },
    ...changes,
  });

test('describes the latest position and the worst of the last minutes', () => {
  assert.deepEqual(
    linesFor(
      [
        fixAt(0, { accuracy: 45 }),
        fixAt(40),
        {
          kind: 'share',
          seenAt: start + 40_000,
          accuracy: 8,
          outcome: 'sent',
        },
        fixAt(41),
      ],
      43,
    ),
    [
      'GPS ±8 m, 2 s old',
      '2 positions in the last 30 s',
      'Last 5 min: worst ±45 m, longest gap 40 s',
      '9 mph, heading 212°, altitude ±12 m',
      'Location access: precise',
      'Trail: Weak GPS. Too inaccurate to tell the trail',
      'Sharing: sent 3 s ago, ±8 m',
    ],
  );
});

test('never calls an invalid or unknown error a good one', () => {
  const lines = linesFor(
    [
      fixAt(0, { accuracy: null }),
      fixAt(1, {
        accuracy: -1,
        speed: -1,
        heading: -1,
        altitudeAccuracy: -1,
        simulated: true,
      }),
    ],
    1,
  );
  assert.deepEqual(lines.slice(0, 5), [
    'GPS invalid position, 0 s old',
    'SIMULATED position',
    '2 positions in the last 30 s',
    'Last 5 min: longest gap 1 s, 2 without a usable error',
    'No speed, no heading, no altitude',
  ]);
});

test('an open gap counts, and old positions are forgotten', () => {
  assert.match(
    linesFor([fixAt(0), fixAt(1)], 100)[2] ?? '',
    /longest gap 1 min 39 s/,
  );
  assert.equal(
    linesFor([fixAt(0)], 301)[0],
    'No GPS position in the last 5 min',
  );
  const { fixes } = [fixAt(0), fixAt(301)].reduce(addGpsEntry, emptyGpsStats);
  assert.equal(fixes.length, 1);
});

test('counts a position once when the map and sharing both get it', () => {
  const stats = addGpsEntry(emptyGpsStats, fixAt(0));
  assert.equal(addGpsEntry(stats, fixAt(0, { seenAt: start + 900 })), stats);
});

test('says when a position was held back, and when nothing is shared', () => {
  const held = {
    kind: 'share',
    seenAt: start,
    accuracy: 1_400,
    outcome: 'held back',
  } as const;
  assert.equal(
    linesFor([fixAt(0), held], 5).at(-1),
    'Sharing: held back 5 s ago, ±1400 m',
  );
  assert.equal(
    linesFor([fixAt(0), held], 5, { sharing: false }).at(-1),
    'Not sharing',
  );
});

test('writes every row of the log with the same columns', () => {
  const rows = toGpsCsv([
    fixAt(0, { accuracy: -1 }),
    { kind: 'share', seenAt: start, accuracy: null, outcome: 'failed' },
  ]).split('\n');
  assert.equal(
    rows[1],
    'position,2023-11-14T22:13:20.000Z,2023-11-14T22:13:20.000Z,44.6,-69.4,-1,4,212.4,90,12,no',
  );
  assert.equal(rows[2], 'failed,2023-11-14T22:13:20.000Z,,,,,,,,,');
  assert.deepEqual(
    new Set(rows.map((row) => row.split(',').length)),
    new Set([11]),
  );
});
