import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allMaps,
  choose,
  isOldMap,
  knownBefore,
  mapToAnnounce,
  mapToShow,
  mayRemove,
} from './mapRevisions.ts';

const old = { id: 5, name: '2025 map' };
const first = { id: 7, name: '2027 map' };
const fixed = { id: 8, name: '2027 map' };
const saved = [old, first];

test('shows the latest map unless they picked another', () => {
  assert.equal(mapToShow({ chosen: null, latest: 7, saved }), 7);
  assert.equal(mapToShow({ chosen: 5, latest: 7, saved }), 5);
  // The organizers went back to the earlier map.
  assert.equal(mapToShow({ chosen: null, latest: 5, saved }), 5);
});

test('makes do with what is on the device', () => {
  assert.equal(mapToShow({ chosen: 4, latest: 8, saved }), 7);
  assert.equal(mapToShow({ chosen: null, latest: 7, saved: [] }), null);
});

test('says when the map shown is not the latest', () => {
  assert.equal(isOldMap({ chosen: 5, latest: 7, saved }), true);
  assert.equal(isOldMap({ chosen: null, latest: 7, saved }), false);
  // A correction is out but not downloaded yet.
  assert.equal(isOldMap({ chosen: null, latest: 8, saved }), true);
  assert.equal(isOldMap({ chosen: null, latest: 7, saved: [] }), false);
});

test('picking the latest follows the latest', () => {
  assert.equal(choose(7, 7), null);
  assert.equal(choose(5, 7), 5);
});

test('lists each map once, newest first, also two of one year', () => {
  assert.deepEqual(
    allMaps({ chosen: null, latest: 8, saved }, [fixed, first]),
    [
      { ...fixed, isLatest: true, isSaved: false },
      { ...first, isLatest: false, isSaved: true },
      { ...old, isLatest: false, isSaved: true },
    ],
  );
});

test('keeps the latest map, and the only one', () => {
  assert.equal(mayRemove(5, { latest: 7, saved }), true);
  assert.equal(mayRemove(7, { latest: 7, saved }), false);
  assert.equal(mayRemove(5, { latest: 7, saved: [old] }), false);
  assert.equal(mayRemove(4, { latest: 7, saved }), false);
});

test('announces a new map once it is here, and nothing else', () => {
  assert.equal(mapToAnnounce({ latest: 7, saved, known: 5 }), 7);
  assert.equal(mapToAnnounce({ latest: 7, saved, known: 7 }), null);
  assert.equal(mapToAnnounce({ latest: 8, saved, known: 7 }), null);
  // The organizers went back to the earlier map.
  assert.equal(mapToAnnounce({ latest: 5, saved, known: 7 }), null);
});

test('the first map is not news, but any after it is', () => {
  assert.equal(knownBefore(null, [], 7), 7);
  assert.equal(knownBefore(null, [old], 7), 5);
  assert.equal(knownBefore(5, [old, first], 8), 5);
});
