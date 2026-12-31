import { missingFrom, ProfileForm } from '@romp/shared';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftProfile } from './profile.ts';

test('starts from the name they go by, with the rest to fill in', () => {
  const draft = draftProfile({ request: null }, 'Pat');
  assert.equal(draft.name, 'Pat');
  assert.deepEqual(missingFrom(draft), [
    'how you’re coming',
    'how the organizers would know you',
  ]);
});

test('an earlier request can be sent again as it was', () => {
  const vehicle = {
    kind: 'land-rover',
    year: 1995,
    model: 'Discovery',
    color: 'green',
  } as const;
  const sent = {
    name: 'Pat Lee',
    attending: 'registered',
    registeredAs: 'Pat Lee',
    message: 'Third Romp, from Bangor',
  } as const;
  const request = { ...sent, status: 'pending', createdAt: 1 } as const;
  assert.deepEqual(
    ProfileForm.parse(draftProfile({ request, vehicle }, 'Someone else')),
    { ...sent, vehicle },
  );
});
