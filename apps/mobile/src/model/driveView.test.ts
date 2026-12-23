import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  angleOnScreen,
  type Gesture,
  headingLetters,
  readGesture,
  isMoved,
  releaseView,
  type Sight,
  startView,
} from './driveView.ts';

const start: Sight = { center: [10, 50], zoom: 17, bearing: 350, pitch: 55 };
const gesture = (change: Partial<Sight>): Gesture => ({
  start,
  latest: { ...start, ...change },
});

const pinch = gesture({
  zoom: 15.8,
  center: [10.001, 50.0005],
  bearing: 2,
  pitch: 45,
});
const drag = gesture({ center: [10.0005, 50] });
const looking = releaseView(startView(17), drag, 'heading', true);

test('tells a pinch from looking around', () => {
  assert.equal(readGesture(pinch), 'zoom');
  assert.equal(readGesture(drag), 'look');
  assert.equal(readGesture(gesture({ center: [10.00001, 50] })), 'tap');
  assert.equal(readGesture(gesture({ bearing: 20 })), 'look');
  assert.equal(readGesture(gesture({ pitch: 30 })), 'tilt');
  assert.equal(readGesture(gesture({ zoom: 18, bearing: 60 })), 'look');
});

test('a pinch keeps following at the new zoom', () => {
  const zoomed = releaseView(startView(17), pinch, 'heading', true);
  assert.equal(zoomed.mode, 'following');
  assert.equal(zoomed.zoom, 15.8);
  assert.equal(releaseView(zoomed, null, 'heading', true).zoom, 15.8);
});

test('dragging looks around, and leaves the whole-area view alone', () => {
  assert.equal(looking.mode, 'looking');
  assert.equal(looking.zoom, 17);
  const area = { ...startView(17), mode: 'area' as const };
  assert.equal(releaseView(area, drag, 'heading', true).mode, 'area');
});

test('stays as the fingers left it until restored', () => {
  assert.equal(isMoved(startView(17), 'heading', 17), false);
  assert.equal(isMoved(looking, 'heading', 17), true);
  assert.equal(releaseView(looking, null, 'heading', true).mode, 'looking');
  const zoomed = releaseView(startView(17), pinch, 'heading', true);
  assert.equal(isMoved(zoomed, 'heading', 17), true);
});

test('tilting keeps following, and each way up keeps its own tilt', () => {
  const tilted = releaseView(
    startView(17),
    gesture({ pitch: 40 }),
    'north',
    true,
  );
  assert.equal(tilted.mode, 'following');
  assert.deepEqual(tilted.pitch, { heading: 55, north: 40 });
  assert.deepEqual(releaseView(tilted, pinch, 'north', true).pitch, {
    heading: 55,
    north: 40,
  });
});

test('remembers that the whole-area view was moved by hand', () => {
  const area = { ...startView(17), mode: 'area' as const };
  assert.equal(releaseView(area, null, 'north', false).adjusted, false);
  assert.equal(releaseView(area, drag, 'north', false).adjusted, true);
});

test('names the heading, but never an old or unknown one', () => {
  assert.deepEqual(
    [0, 22, 23, 90, 338, 359, -45].map((course) =>
      headingLetters(course, true),
    ),
    ['N', 'N', 'NE', 'E', 'N', 'N', 'NW'],
  );
  assert.equal(headingLetters(90, false), null);
  assert.equal(headingLetters(null, true), null);
});

test('lines directions up with the tilted map', () => {
  const at = (direction: number, bearing: number, pitch: number) =>
    Math.round(angleOnScreen(direction, { bearing, pitch }));
  assert.equal(at(0, 90, 0), -90);
  assert.equal(at(45, 0, 0), 45);
  assert.equal(at(45, 0, 60), 63);
  assert.equal(at(90, 0, 60), 90);
  assert.equal(at(180, 0, 60), 180);
});
