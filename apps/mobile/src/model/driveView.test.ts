import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  angleOnScreen,
  type Gesture,
  headingLetters,
  readGesture,
  releaseView,
  RETURN_MS,
  shouldReturn,
  type Sight,
  startView,
  touchView,
} from './driveView.ts';
import type { Fix } from './trailMatch.ts';

const start: Sight = { center: [10, 50], zoom: 17, bearing: 350, pitch: 55 };
const gesture = (change: Partial<Sight>): Gesture => ({
  start,
  latest: { ...start, ...change },
});

const fix = (north = 0, extra: Partial<Fix> = {}): Fix => ({
  lon: 10,
  lat: 50 + north / 111_195,
  accuracy: 5,
  heading: null,
  speed: 1.2,
  at: 0,
  ...extra,
});
const pinch = gesture({
  zoom: 15.8,
  center: [10.001, 50.0005],
  bearing: 2,
  pitch: 45,
});
const drag = gesture({ center: [10.0005, 50] });
const looking = releaseView(startView(17), drag, 'heading', 0, fix());

test('tells a pinch from looking around', () => {
  assert.equal(readGesture(pinch), 'zoom');
  assert.equal(readGesture(drag), 'look');
  assert.equal(readGesture(gesture({ center: [10.00001, 50] })), 'tap');
  assert.equal(readGesture(gesture({ bearing: 20 })), 'look');
  assert.equal(readGesture(gesture({ pitch: 30 })), 'tilt');
  assert.equal(readGesture(gesture({ zoom: 18, bearing: 60 })), 'look');
});

test('a pinch keeps following at the new zoom', () => {
  const zoomed = releaseView(startView(17), pinch, 'heading', 0, fix());
  assert.equal(zoomed.mode, 'following');
  assert.equal(zoomed.zoom, 15.8);
  assert.equal(releaseView(zoomed, null, 'heading', 0, fix()).zoom, 15.8);
});

test('dragging looks around, and leaves the whole-area view alone', () => {
  assert.equal(looking.mode, 'looking');
  assert.equal(looking.zoom, 17);
  const area = { ...startView(17), mode: 'area' as const };
  assert.equal(releaseView(area, drag, 'heading', 0, fix()).mode, 'area');
  assert.equal(shouldReturn(area, fix(100), true, RETURN_MS * 9), false);
});

test('goes back once left alone and the truck has driven on', () => {
  assert.equal(shouldReturn(looking, fix(20), true, RETURN_MS), true);
  assert.equal(shouldReturn(looking, fix(20), true, RETURN_MS - 1), false);
});

test('stays while the truck is stopped, drifting or lost', () => {
  const later = RETURN_MS * 30;
  assert.equal(shouldReturn(looking, fix(5), true, later), false);
  assert.equal(
    shouldReturn(looking, fix(20, { speed: 0 }), true, later),
    false,
  );
  assert.equal(
    shouldReturn(looking, fix(20, { speed: null, accuracy: 30 }), true, later),
    false,
  );
  assert.equal(shouldReturn(looking, fix(90), false, later), false);
  assert.equal(shouldReturn(looking, null, false, later), false);
});

test('something resting on the screen does not freeze the map', () => {
  const resting = touchView(startView(17), 0, fix());
  assert.equal(shouldReturn(resting, fix(20), true, RETURN_MS - 1), false);
  assert.equal(shouldReturn(resting, fix(20), true, RETURN_MS), true);
});

test('tilting keeps following, and each way up keeps its own tilt', () => {
  const tilted = releaseView(
    startView(17),
    gesture({ pitch: 40 }),
    'north',
    0,
    fix(),
  );
  assert.equal(tilted.mode, 'following');
  assert.deepEqual(tilted.pitch, { heading: 55, north: 40 });
  assert.deepEqual(releaseView(tilted, pinch, 'north', 0, fix()).pitch, {
    heading: 55,
    north: 40,
  });
});

test('remembers that the whole-area view was moved by hand', () => {
  const area = { ...startView(17), mode: 'area' as const };
  assert.equal(releaseView(area, null, 'north', 0, null).adjusted, false);
  assert.equal(releaseView(area, drag, 'north', 0, null).adjusted, true);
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
