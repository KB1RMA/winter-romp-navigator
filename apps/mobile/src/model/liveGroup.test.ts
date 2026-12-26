import type { GroupState, Position } from '@romp/shared';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyLive } from './liveGroup.ts';

const fix: Position = {
  lat: 44.61,
  lon: -69.464,
  accuracy: 5,
  heading: null,
  speed: null,
  at: 1,
  source: 'app',
};

const member = (id: string) => ({
  id,
  name: id,
  truck: '',
  leader: false,
  simulated: false,
  position: fix,
});

const group: GroupState = {
  id: 'group',
  code: 'ABC234',
  name: 'Series Trucks',
  tag: '',
  published: false,
  radio: null,
  nearby: null,
  requests: [],
  members: [member('a'), member('b')],
};

test('takes a whole group in place of the last one', () => {
  const next = { ...group, name: 'Renamed' };
  assert.equal(applyLive(group, { type: 'group', group: next }), next);
});

test('moves one member and leaves the rest', () => {
  const position = { ...fix, at: 2 };
  const next = applyLive(group, {
    type: 'position',
    memberId: 'b',
    position,
  });
  assert.deepEqual(next?.members, [member('a'), { ...member('b'), position }]);
  assert.equal(group.members[1]?.position, fix);
});

test('forgets a position that stopped being shared', () => {
  const next = applyLive(group, {
    type: 'position',
    memberId: 'a',
    position: null,
  });
  assert.equal(next?.members[0]?.position, null);
});

test('drops a position with no group to put it in', () => {
  assert.equal(
    applyLive(null, { type: 'position', memberId: 'a', position: fix }),
    null,
  );
});
