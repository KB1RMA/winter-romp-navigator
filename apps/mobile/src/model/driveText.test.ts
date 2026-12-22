import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  describeAfter,
  describeNext,
  describePlace,
  describeTrail,
  describeTurn,
  labelPlace,
  formatAhead,
} from './driveText.ts';
import type { Ahead, Turn } from './lookAhead.ts';
import type { Network, NetworkTrail } from './network.ts';

const trail = (name: string, extra: Partial<NetworkTrail> = {}) => ({
  id: name,
  name,
  notes: '',
  direction: 'unmarked' as const,
  oneWay: null,
  frozenOnly: false,
  unconfirmed: false,
  difficulty: null,
  line: [],
  length: 500,
  profile: null,
  ...extra,
});
const network: Network = {
  trails: [trail('Ridge'), trail('Bog'), trail('Hill')],
  profileStep: 10,
  junctions: [],
};
const ahead = (extra: Partial<Ahead>): Ahead => ({
  trail: trail('Ridge'),
  alsoNamed: [],
  direction: 'unmarked',
  way: 'forward',
  frozenOnly: false,
  junctions: [],
  end: null,
  hill: null,
  heights: null,
  ...extra,
});
const turn = (extra: Partial<Turn>): Turn => ({
  side: 'left',
  angle: -90,
  trails: [trail('Bog')],
  stays: false,
  direction: 'unmarked',
  ...extra,
});

test('rounds distances to what GPS can support', () => {
  assert.deepEqual([3, 26, 137, 700].map(formatAhead), [
    '10 ft',
    '90 ft',
    '450 ft',
    '0.4 mi',
  ]);
});

test('says plainly when the place is not known', () => {
  const title = (where: Parameters<typeof describePlace>[1]) =>
    describePlace(network, where).title;
  assert.equal(title({ status: 'waiting' }), 'Finding your position');
  assert.equal(title({ status: 'off' }), 'Off trail');
  assert.deepEqual(describePlace(network, { status: 'old', ageMs: 35_000 }), {
    title: 'GPS lost',
    detail: 'Last position 35 sec ago',
  });
  assert.deepEqual(
    describePlace(network, {
      status: 'unsure',
      reason: 'close-trails',
      maybe: ['Ridge', 'Bog'],
    }),
    { title: 'Not sure which trail', detail: 'Ridge or Bog' },
  );
});

test('puts the direction first, and never calls a doubtful one settled', () => {
  const first = (direction: Ahead['direction']) =>
    describeTrail(ahead({ direction }))[0];
  assert.equal(first('against')?.tone, 'danger');
  assert.equal(first('unconfirmed')?.text, 'Direction unconfirmed');
  assert.equal(first('one-way')?.tone, 'caution');
});

test('mentions steep ground and ice only when they matter', () => {
  const texts = describeTrail(
    ahead({
      frozenOnly: true,
      hill: { percent: -12, distance: 100, length: 60 },
    }),
  ).map(({ text }) => text);
  assert.deepEqual(texts, [
    'Direction not marked',
    'Cross only when frozen',
    'Steep descent in 350 ft, up to about 12% for 200 ft',
  ]);
  assert.equal(
    describeTrail(ahead({ hill: { percent: 16, distance: 0, length: 30 } }))[1]
      ?.text,
    'Very steep climb now, up to about 16% for 100 ft',
  );
});

test('warns about a turn against a one-way trail before anything else', () => {
  const frozen = [trail('Bog', { frozenOnly: true })];
  assert.equal(
    describeTurn(turn({ trails: frozen, direction: 'against' })).warning?.tone,
    'danger',
  );
  assert.equal(
    describeTurn(turn({ trails: frozen })).warning?.text,
    'Only when frozen',
  );
  assert.equal(describeTurn(turn({})).warning, null);
});

test('labels the place, and says when nothing is ahead', () => {
  assert.equal(labelPlace({ status: 'off' }), 'Your position');
  assert.equal(
    describeNext(ahead({ end: 90 }), undefined),
    'Trail ends in 300 ft',
  );
  assert.equal(
    describeNext(ahead({ way: null }), undefined),
    'Drive on to see what is ahead',
  );
  assert.equal(
    describeNext(ahead({}), undefined),
    'No junction ahead on this trail',
  );
});

test('gives the junction after next only to a truck that may stay on', () => {
  const stay = turn({ side: 'ahead', trails: [trail('Ridge')], stays: true });
  const at = (distance: number, turns: Turn[]) => ({
    id: String(distance),
    distance,
    turns,
  });
  const after = at(300, [
    stay,
    turn({}),
    turn({ side: 'right', trails: [trail('Hill')], direction: 'against' }),
  ]);
  assert.equal(
    describeAfter([at(100, [stay]), after]),
    'Stay on, then in 1000 ft: Left Bog',
  );
  assert.equal(
    describeAfter([at(100, [{ ...stay, direction: 'against' }]), after]),
    null,
  );
  assert.equal(describeAfter([at(100, [stay])]), null);
});
