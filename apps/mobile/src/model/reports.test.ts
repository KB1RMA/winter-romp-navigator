import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NewReport, Report, ReportFeed } from '@romp/shared';
import {
  addReport,
  block,
  blockedIds,
  confirm,
  describeConfirmations,
  describeReport,
  editReport,
  flag,
  freshness,
  noReports,
  photoAdded,
  photosWanted,
  removeReport,
  type ReportState,
  takeFeed,
  taskDone,
  taskRefused,
  tasks,
  unfinishedReport,
} from './reports.ts';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const HOUR = 60 * MIN;

const NEW: NewReport = {
  obstacle: { id: 'spot', name: '', lat: 44.6, lon: -69.4 },
  condition: 'hard',
  note: '',
  at: NOW,
};
const listed = (id: string, photo = false): Report => ({
  id,
  obstacleId: 'spot',
  condition: 'hard',
  note: '',
  photo,
  at: NOW,
  confirmations: 0,
  confirmedAt: null,
  flagged: false,
});
const feed = (...reports: Report[]): ReportFeed => ({
  version: 1,
  photos: true,
  obstacles: [],
  reports,
});
const types = (state: ReportState) => tasks(state).map(({ type }) => type);

const first = (state: ReportState) => {
  const [task] = tasks(state);
  assert.ok(task);

  return task;
};

const refusal = { message: 'Too large', missing: false };

test('always says how old a report is', () => {
  const said = (ago: number, confirmedAgo?: number) =>
    describeReport(
      {
        condition: 'hard',
        at: NOW - ago,
        confirmedAt: confirmedAgo === undefined ? null : NOW - confirmedAgo,
      },
      NOW,
    );
  assert.equal(said(10_000), 'Hard, just now');
  assert.equal(said(25 * MIN), 'Hard, 25 min ago');
  assert.equal(said(3 * HOUR), 'Hard, 3 hr ago');
  assert.equal(said(7 * HOUR), 'Old report: Hard, 7 hr ago');
  assert.equal(said(26 * HOUR), 'Old report: Hard, 1 day ago');
  assert.equal(said(7 * HOUR, 5 * MIN), 'Hard, 7 hr ago');
});

test('ages within hours, unless someone confirms it', () => {
  const after = (hours: number, confirmedAt: number | null = null) =>
    freshness({ at: NOW - hours * HOUR, confirmedAt }, NOW);
  assert.deepEqual(
    [1, 3, 6].map((hours) => after(hours)),
    ['fresh', 'aging', 'old'],
  );
  assert.equal(after(6, NOW - HOUR), 'fresh');
  assert.equal(
    describeConfirmations({ confirmations: 3, confirmedAt: NOW - HOUR }, NOW),
    'Still like this 1 hr ago (3 people)',
  );
  assert.equal(
    describeConfirmations({ confirmations: 0, confirmedAt: null }, NOW),
    null,
  );
});

test('sends a report before its photo, once each', () => {
  const added = photoAdded(addReport(noReports, 'a', NEW), 'a');
  assert.deepEqual(types(added), ['report']);
  const sent = taskDone(added, first(added), 'spot');
  assert.deepEqual(types(sent), ['photo']);
  assert.deepEqual(types(taskDone(sent, first(sent))), []);
});

test('sends a note added while the report was on its way', () => {
  const added = addReport(noReports, 'a', NEW);
  const edited = editReport(added, 'a', { note: ' Icy ', name: 'Mud hole' });
  const after = taskDone(edited, first(added), 'spot');
  const again = first(after);
  assert.ok(again.type === 'report');
  assert.equal(again.report.note, 'Icy');
  assert.notEqual(again.key, first(added).key);
  assert.deepEqual(types(taskDone(after, again, 'spot')), []);
});

test('deletes on the server even what it may never have received', () => {
  const removed = removeReport(addReport(noReports, 'a', NEW), 'a');
  assert.deepEqual(types(removed), ['delete']);
  const missing = { message: 'Report not found', missing: true };
  assert.deepEqual(taskRefused(removed, first(removed), missing).own, []);
});

test('stops trying what the server refused, and says why', () => {
  const added = addReport(noReports, 'a', NEW);
  const refused = taskRefused(added, first(added), refusal);
  assert.deepEqual(types(refused), []);
  assert.equal(refused.own[0]?.problem, 'Too large');
  // Changing it is worth another try.
  assert.deepEqual(types(editReport(refused, 'a', { note: 'x', name: '' })), [
    'report',
  ]);

  const sent = photoAdded(taskDone(added, first(added), 'spot'), 'a');
  const noPhoto = taskRefused(sent, first(sent), refusal);
  assert.deepEqual(types(noPhoto), []);
  assert.equal(noPhoto.own[0]?.photo, 'none');
  assert.equal(noPhoto.own[0].sent, true);
});

test('drops a sent report once the server no longer lists it, never one still waiting', () => {
  const both = addReport(addReport(noReports, 'sent', NEW), 'waiting', NEW);
  const state = taskDone(both, first(both), 'spot');
  assert.equal(takeFeed(state, feed(listed('sent'))).own.length, 2);
  assert.deepEqual(
    takeFeed(state, feed()).own.map(({ id }) => id),
    ['waiting'],
  );
});

test('sends each confirmation and flag once', () => {
  const start = { ...noReports, feed: feed(listed('a')) };
  const both = flag(confirm(start, 'a', NOW), 'a', NOW);
  assert.deepEqual(types(both), ['confirm', 'flag']);
  const done = tasks(both).reduce((state, task) => taskDone(state, task), both);
  assert.deepEqual(types(done), []);
  // They can say so again later.
  assert.deepEqual(types(confirm(done, 'a', NOW + HOUR)), ['confirm']);
  assert.deepEqual(takeFeed(done, feed()).confirmed, []);
});

test('keeps the photos of listed reports, and drops the rest', () => {
  const state: ReportState = {
    ...noReports,
    feed: feed(listed('a', true), listed('b', true), listed('c')),
    photos: ['a', 'gone'],
  };
  assert.deepEqual(photosWanted(state), { fetch: ['b'], remove: ['gone'] });
  assert.deepEqual(photosWanted(flag(state, 'a', NOW)), {
    fetch: ['b'],
    remove: ['a', 'gone'],
  });
  const own = photoAdded(addReport(state, 'mine', NEW), 'mine');
  assert.deepEqual(photosWanted(own).remove, ['gone']);
});

test('offers to finish the last report for a while, unless it has a note or photo', () => {
  const two = addReport(
    addReport(noReports, 'a', { ...NEW, at: NOW - HOUR }),
    'b',
    NEW,
  );
  const offered = (state: ReportState, now = NOW) =>
    unfinishedReport(state, now)?.id;
  assert.equal(offered(two), 'b');
  assert.equal(offered(photoAdded(two, 'b')), 'a');
  assert.equal(offered(editReport(two, 'b', { note: 'x', name: '' })), 'a');
  assert.equal(offered(removeReport(two, 'b')), 'a');
  assert.equal(offered(two, NOW + 4 * HOUR), undefined);
});

test('holds on to a photo the server has nowhere to store', () => {
  const added = photoAdded(addReport(noReports, 'a', NEW), 'a');
  const sent = taskDone(added, first(added), 'spot');
  const list = feed(listed('a'));
  assert.deepEqual(types(takeFeed(sent, { ...list, photos: false })), []);
  assert.deepEqual(types(takeFeed(sent, list)), ['photo']);
});

test('hides a blocked person at once, and what else the server says is theirs', () => {
  const state = block(takeFeed(noReports, feed(listed('a', true))), 'a', NOW);
  assert.deepEqual(types(state), ['block']);
  assert.deepEqual([...blockedIds(state)], ['a']);
  assert.deepEqual(photosWanted(state).fetch, []);
  const sent = taskDone(state, first(state));
  const newer = takeFeed(sent, {
    ...feed(listed('a', true), listed('b', true)),
    blocked: ['a', 'b'],
  });
  assert.deepEqual([...blockedIds(newer)], ['a', 'b']);
  assert.deepEqual(photosWanted(newer).fetch, []);
});

test('keeps a block to send after its report leaves the list', () => {
  const state = block(takeFeed(noReports, feed(listed('a'))), 'a', NOW);
  const newer = takeFeed(state, feed(listed('b')));
  assert.deepEqual(types(newer), ['block']);
  const sent = taskDone(newer, first(newer));
  assert.deepEqual(takeFeed(sent, feed(listed('b'))).blocked, []);
});
