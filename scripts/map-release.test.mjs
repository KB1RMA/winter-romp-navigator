import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  planEarlier,
  planLatest,
  whyNotToProduction,
} from '../apps/api/scripts/mapRelease.ts';
import { NO_MAPS } from '../packages/shared/src/map.ts';

const collection = (count) => ({
  type: 'FeatureCollection',
  features: Array.from({ length: count }, (_, index) => ({ index })),
});
const map = (builtAt, trails, more = {}) => ({
  format: 1,
  builtAt,
  trails: collection(trails),
  history: [{ year: 2027, trails: collection(0) }],
  ...more,
});
const ids = (release) => ({
  revisions: release.revisions.map(({ builtAt }) => builtAt),
  listed: release.list?.revisions.map(({ id }) => id) ?? null,
  listLatest: release.list?.latest ?? null,
  latest: release.latest?.builtAt ?? null,
});
const listOf = (latest, ...revisions) => ({
  latest,
  revisions: revisions.map((id) => ({ id, name: '2027 map' })),
});

test('a new map goes on the list and live', () => {
  const live = map(1, 5);
  assert.deepEqual(
    ids(
      planLatest({ list: listOf(1, 1), live, newest: live, pack: map(2, 6) }),
    ),
    { revisions: [2], listed: [2, 1], listLatest: 2, latest: 2 },
  );
});

test('the map that was live before there was a list keeps its id', () => {
  const first = { list: NO_MAPS, live: map(1, 5), newest: null };
  // Unchanged, so nobody may be told of a new one.
  assert.deepEqual(ids(planLatest({ ...first, pack: map(2, 5) })), {
    revisions: [1],
    listed: [1],
    listLatest: 1,
    latest: null,
  });
  assert.deepEqual(ids(planLatest({ ...first, pack: map(2, 6) })), {
    revisions: [1, 2],
    listed: [2, 1],
    listLatest: 2,
    latest: 2,
  });
});

test('an unchanged map changes nothing, unless it gets a name', () => {
  const live = map(1, 5, { name: 'Checked' });
  const now = { list: listOf(1, 1), live, newest: live, pack: map(2, 5) };
  assert.deepEqual(ids(planLatest(now)), {
    revisions: [],
    listed: null,
    listLatest: null,
    latest: null,
  });
  assert.equal(planLatest({ ...now, name: 'Checked' }).latest, null);
  assert.equal(
    planLatest({ ...now, name: 'Checked twice' }).latest.name,
    'Checked twice',
  );
});

test('trying again finishes what stopped before the map went live', () => {
  assert.deepEqual(
    ids(
      planLatest({
        list: listOf(2, 2, 1),
        live: map(1, 5),
        newest: map(2, 6),
        pack: map(3, 6),
      }),
    ),
    { revisions: [], listed: null, listLatest: null, latest: 2 },
  );
});

test('an earlier map never goes live', () => {
  const live = map(3, 5);
  assert.deepEqual(ids(planEarlier({ list: NO_MAPS, live, pack: map(1, 4) })), {
    revisions: [3, 1],
    listed: [3, 1],
    listLatest: 3,
    latest: null,
  });
  assert.deepEqual(
    ids(planEarlier({ list: listOf(3, 3), live, pack: map(1, 4) })),
    { revisions: [1], listed: [3, 1], listLatest: 3, latest: null },
  );
});

test('production takes no sample, and nothing unconfirmed', () => {
  const live = map(1, 92);
  assert.match(
    whyNotToProduction(map(2, 2, { sample: true }), live, '2'),
    /sample/,
  );
  assert.match(
    whyNotToProduction(map(2, 2), live, undefined),
    /has 2 trails, and the live map \("2027 map"\) has 92\..*--confirm 2$/,
  );
  assert.match(whyNotToProduction(map(2, 2), live, '92'), /Nothing is publ/);
  assert.equal(whyNotToProduction(map(2, 93), live, '93'), null);
});
