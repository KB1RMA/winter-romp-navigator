import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isHidden } from './access.ts';
import { glide } from './glide.ts';
import {
  heightReader,
  heightTile,
  isSurveyed,
  unpackHeights,
} from './heightGrid.ts';
import { addPace, describePace, emptyPaceLog } from './pace.ts';
import {
  directionMark,
  HILL_SCALES,
  type HillScale,
  nextHillScale,
  stepHillScale,
  otherTrucks,
  practiceOthers,
} from './reliefScene.ts';

const header = {
  west: -69.5,
  south: 44.5,
  east: -69.4,
  north: 44.6,
  rows: 3,
  columns: 4,
  lowest: 30,
  step: 0.1,
};
const steps = [0, 10, 20, 30, 5, 700, 25, 35, 10, 20, 30, 0];

/** The same packing as scripts/pack-heights.mjs. */
const pack = (values: number[], columns: number) => {
  const surprises = values.map((value, index) => {
    const first = index % columns === 0;
    const left = first ? 0 : (values[index - 1] ?? 0);
    const above = values[index - columns] ?? 0;
    const corner = first ? 0 : (values[index - columns - 1] ?? 0);

    return (value - left - above + corner) & 0xffff;
  });

  return Uint8Array.from([
    ...surprises.map((value) => value & 0xff),
    ...surprises.map((value) => value >> 8),
  ]);
};

const grid = unpackHeights(pack(steps, header.columns), header);

test('packed heights come back the same', () => {
  assert.deepEqual([...grid.steps], steps);
});

test('heights are read from the middle of each cell', () => {
  const heightAt = heightReader(grid);
  // Second row, second column.
  assert.ok(Math.abs(heightAt(-69.4625, 44.55) - 100) < 0.01);
});

test('the ground levels out beyond the survey', () => {
  const heightAt = heightReader(grid);
  const far = heightAt(-69.9, 44.55);
  assert.ok(Math.abs(far - heightAt(-69, 44.9)) < 0.001);
  assert.equal(isSurveyed(header, [-69.9, 44.55]), false);
  assert.equal(isSurveyed(header, [-69.45, 44.55]), true);
});

test('height tiles hold the height in red, green and blue', () => {
  const size = 4;
  const pixels = heightTile(() => 123.5, { z: 14, x: 5029, y: 5900, size });
  const [red = 0, green = 0, blue = 0, alpha] = pixels;
  assert.equal(pixels.length, size * size * 4);
  assert.equal(red * 256 + green + blue / 256 - 32_768, 123.5);
  assert.equal(alpha, 255);
});

test('a direction shows only when it is settled', () => {
  const network = [
    { id: 'settled', oneWay: 'backward' as const },
    { id: 'open', oneWay: null },
  ];
  const mark = (
    id: string,
    direction: 'one-way' | 'mixed' | 'disputed' | 'unmarked',
    unconfirmed = false,
  ) => directionMark({ id, direction, unconfirmed }, network);
  assert.equal(mark('settled', 'one-way'), 'one-way');
  assert.equal(mark('open', 'one-way'), 'unconfirmed');
  assert.equal(mark('open', 'disputed'), 'unconfirmed');
  assert.equal(mark('open', 'mixed'), 'unconfirmed');
  assert.equal(mark('open', 'unmarked'), 'none');
  assert.equal(mark('settled', 'one-way', true), 'unconfirmed');
});

test('other trucks carry their age, and made-up ones say so', () => {
  const now = 1_800_000_000_000;
  const member = {
    id: 'a',
    name: 'Alex',
    truck: '',
    leader: false,
    simulated: false,
    position: {
      lat: 44.6,
      lon: -69.45,
      accuracy: 5,
      heading: null,
      speed: null,
      at: now - 12 * 60_000,
      source: 'app' as const,
    },
  };
  const found = otherTrucks([member, { ...member, position: null }], now);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.label, 'Alex\n12 min ago');
  assert.equal(found[0].stale, true);
  // The vehicle is labeled apart, so a long one cannot crowd the age off the map.
  const [driving] = otherTrucks(
    [{ ...member, truck: '1995 Discovery, green' }],
    now,
  );
  assert.equal(driving?.label, 'Alex\n12 min ago');
  assert.equal(driving.vehicle, '1995 Discovery, green');
  assert.ok(
    practiceOthers([{ number: 2, lon: 0, lat: 0 }], 0).every(
      ({ simulated, label }) => simulated && label.startsWith('Practice'),
    ),
  );
});

test('a truck whose position is far off or unknown says so', () => {
  const now = 1_800_000_000_000;
  const shown = (accuracy: number | null) =>
    otherTrucks(
      [
        {
          id: 'a',
          name: 'Alex',
          truck: '',
          leader: false,
          simulated: false,
          position: {
            lat: 44.6,
            lon: -69.45,
            accuracy,
            heading: null,
            speed: null,
            at: now,
            source: 'app',
          },
        },
      ],
      now,
    ).map(({ label, rough }) => [label, rough]);
  assert.deepEqual(shown(40), [['Alex\nnow', false]]);
  assert.deepEqual(shown(143), [['Alex\nnow · ±150 m', true]]);
  assert.deepEqual(shown(null), [['Alex\nnow · accuracy unknown', true]]);
});

test('the view turns the short way and never slides across a jump', () => {
  const from = { lon: -69.45, lat: 44.6, bearing: 350 };
  assert.equal(glide(from, { ...from, bearing: 10 }, 0.5).bearing, 0);
  const away = { ...from, lat: 44.7 };
  assert.deepEqual(glide(from, away, 0.1), away);
});

test('the hill scale comes back around', () => {
  assert.equal(
    HILL_SCALES.reduce<HillScale>((scale) => nextHillScale(scale), 1),
    1,
  );
});

test('less and more hill stop at either end', () => {
  assert.equal(stepHillScale(3, 1), 4);
  assert.equal(stepHillScale(3, -1), 2);
  assert.equal(stepHillScale(1, -1), 1);
  assert.equal(stepHillScale(5, 1), 5);
});

test('speed readings add up over a long drive', () => {
  const log = [
    { fps: 60, drawn: 30, slowestMs: 18 },
    { fps: 20, drawn: 10, slowestMs: 140 },
  ].reduce(addPace, emptyPaceLog);
  assert.equal(log.averageFps, 40);
  assert.equal(log.worstFps, 20);
  assert.equal(log.roughSeconds, 1);
  assert.ok(
    describePace(
      log,
      { appBytes: 104_857_600, freeBytes: null, heat: 'normal' },
      0,
    ).includes('App 100 MB, device has ? left'),
  );
});

test('the 3D route is locked with the rest of the map', () => {
  assert.equal(isHidden('relief', true), true);
});
