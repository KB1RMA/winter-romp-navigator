import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addFix,
  addSent,
  describeGps,
  emptyGpsLog,
  endRun,
  type GpsDetails,
  type GpsFix,
} from './gpsLog.ts';

const fix = (at: number, extra: Partial<GpsFix> = {}): GpsFix => ({
  at,
  lat: 44.5,
  lon: -71.25,
  accuracy: 5,
  altitudeAccuracy: 8,
  speed: 4.4704,
  heading: 274,
  simulated: false,
  ...extra,
});
const details = (
  at: number | null,
  extra: Partial<GpsDetails> = {},
): GpsDetails => ({
  at,
  altitude: 300,
  speedAccuracy: 0.45,
  courseAccuracy: 6,
  accessory: false,
  always: false,
  precise: true,
  battery: 0.8,
  charging: false,
  lowPower: false,
  ...extra,
});
const idle = { screen: false, sharing: false, recording: false };
const MINUTE = 60_000;

test('describes a fix with its age, error and what iOS adds', () => {
  const log = addFix(emptyGpsLog, fix(10_000), details(10_000), 10_000);

  assert.deepEqual(describeGps(log, { ...idle, screen: true }, 13_000), [
    'Fix 3 s old, error ±5 m (16 ft)',
    '44.50000, -71.25000',
    'Altitude 300 m (984 ft) ±8 m',
    'Speed 10 ±1.0 mph, heading 274° ±6°',
    'In use by: this screen',
    'Allowed while using, precise',
    'Battery 80%, not charging',
    'Battery change: 0% in 0 s',
  ]);
});

test('leaves out details about another fix, and says what is unknown', () => {
  const log = addFix(
    emptyGpsLog,
    fix(10_000, { accuracy: null, speed: null, heading: null }),
    details(2_000),
    10_000,
  );
  const lines = describeGps(log, idle, 10_000);

  assert.ok(lines.includes('Fix 0 s old, error unknown'));
  assert.ok(lines.includes('Speed unknown, heading unknown'));
  assert.ok(!lines.some((line) => line.startsWith('Altitude')));
});

test('marks simulated positions', () => {
  const log = addFix(emptyGpsLog, fix(1, { simulated: true }), null, 1);

  assert.ok(
    describeGps(log, idle, 1).includes('SIMULATED, not a real position'),
  );
});

test('counts a fix once when sharing and a map both get it', () => {
  const log = [1_000, 1_000, 2_000, 5_000].reduce(
    (before, at) => addFix(before, fix(at, { accuracy: at / 1_000 }), null, at),
    emptyGpsLog,
  );

  assert.equal(log.recent.length, 3);
  const lines = describeGps(log, idle, 5_000);
  assert.ok(lines.includes('Last 3: every 2.0 s, longest wait 3 s'));
  assert.ok(lines.includes('Error from 1 to 5 m'));
});

test('measures the battery from when it was last unplugged', () => {
  const readings: [number, number, boolean][] = [
    [0, 0.5, true],
    [10, 0.9, true],
    [20, 0.9, false],
    [60, 0.84, false],
  ];
  const log = readings.reduce(
    (before, [minute, battery, charging]) =>
      addFix(
        before,
        fix(minute * MINUTE + 1),
        details(null, { battery, charging }),
        minute * MINUTE,
      ),
    emptyGpsLog,
  );

  assert.ok(
    describeGps(log, idle, 60 * MINUTE).includes(
      'Battery change: -6% in 40 min',
    ),
  );
});

const withBattery = (readings: [number, number, boolean][]) =>
  readings.reduce(
    (before, [minute, battery, charging]) =>
      addFix(
        before,
        fix(minute * MINUTE),
        details(null, { battery, charging }),
        minute * MINUTE,
      ),
    emptyGpsLog,
  );

test('starts the battery over when a charge between two fixes was missed', () => {
  const log = withBattery([
    [1, 0.5, false],
    [30, 0.9, false],
    [50, 0.88, false],
  ]);

  assert.ok(
    describeGps(log, idle, 50 * MINUTE).includes(
      'Battery change: -2% in 20 min',
    ),
  );
});

test('measures a charge from when it was plugged in', () => {
  const log = withBattery([
    [1, 0.5, false],
    [2, 0.5, true],
    [12, 0.6, true],
  ]);

  assert.ok(
    describeGps(log, idle, 12 * MINUTE).includes(
      'Battery change: +10% in 10 min',
    ),
  );
});

test('keeps the last battery level when a fix comes without one, and says how old it is', () => {
  const log = addFix(
    withBattery([[1, 0.5, false]]),
    fix(5 * MINUTE),
    null,
    5 * MINUTE,
  );

  assert.ok(
    describeGps(log, idle, 5 * MINUTE).includes(
      'Battery 50%, not charging, read 4 min ago',
    ),
  );
});

test('ignores a fix older than the newest', () => {
  const log = addFix(emptyGpsLog, fix(5_000), null, 5_000);

  assert.equal(addFix(log, fix(4_000), null, 6_000), log);
});

test('never calls a fix from ahead of the clock current', () => {
  const log = addFix(emptyGpsLog, fix(10 * MINUTE), null, 10 * MINUTE);

  assert.equal(
    describeGps(log, idle, MINUTE)[0],
    'Fix of unknown age, error ±5 m (16 ft)',
  );
  // The time shown only moves once a second, so a new fix can be just ahead of it.
  assert.equal(
    describeGps(log, idle, 10 * MINUTE - 900)[0],
    'Fix 0 s old, error ±5 m (16 ft)',
  );
});

test('does not count the time nothing asked for positions as a wait', () => {
  const before = [1_000, 2_000].reduce(
    (log, at) => addFix(log, fix(at), null, at),
    emptyGpsLog,
  );
  const start = 30 * MINUTE;
  const log = [start, start + 1_000].reduce(
    (earlier, at) => addFix(earlier, fix(at), null, at),
    endRun(before),
  );

  assert.ok(
    describeGps(log, idle, start + 1_000).includes(
      'Last 2: every 1.0 s, longest wait 1 s',
    ),
  );
});

test('leaves out an old position the system hands over first', () => {
  const start = 30 * MINUTE;
  const fixes: [number, number][] = [
    [MINUTE, start],
    [start + 500, start + 500],
    [start + 1_500, start + 1_500],
  ];
  const log = fixes.reduce(
    (before, [at, now]) => addFix(before, fix(at), null, now),
    emptyGpsLog,
  );

  assert.ok(
    describeGps(log, idle, start + 1_500).includes(
      'Last 2: every 1.0 s, longest wait 1 s',
    ),
  );
});

test('still counts a real wait for the second position', () => {
  const log = [1_000, 61_000].reduce(
    (before, at) => addFix(before, fix(at), null, at),
    emptyGpsLog,
  );

  assert.ok(
    describeGps(log, idle, 61_000).includes(
      'Last 2: every 60.0 s, longest wait 1 min',
    ),
  );
});

test('counts what reached the group', () => {
  const log = addSent(addSent(emptyGpsLog, true, 1_000), false, 5_000);

  assert.deepEqual(describeGps(log, { ...idle, sharing: true }, 9_000), [
    'No position yet',
    'In use by: sharing',
    'Sent to group 1×, 1 failed, last 8 s ago',
  ]);
});
