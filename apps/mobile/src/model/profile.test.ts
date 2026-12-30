import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  draftProfile,
  missingFrom,
  requestFrom,
  vehicleFrom,
} from './profile.ts';

const complete = {
  name: ' Pat Lee ',
  attending: 'registered',
  registeredAs: 'Pat Lee',
  message: 'Third Romp, from Bangor',
} as const;
const vehicle = {
  kind: 'land-rover',
  year: 1995,
  model: 'Discovery',
  color: 'green',
} as const;

test('sends a request only once all of it is there', () => {
  assert.deepEqual(requestFrom(complete, vehicle), {
    ...complete,
    name: 'Pat Lee',
    vehicle,
  });
  assert.equal(requestFrom(complete, null), null);
  assert.equal(requestFrom({ ...complete, message: ' ' }, vehicle), null);
  assert.equal(requestFrom({ ...complete, attending: '' }, vehicle), null);
});

test('has nothing to send for someone who has not registered', () => {
  const draft = { ...complete, attending: 'not-yet' } as const;
  assert.equal(requestFrom(draft, vehicle), null);
});

test('asks passengers who they ride with instead of what they drive', () => {
  const passenger = { ...complete, attending: 'passenger' } as const;
  assert.equal(requestFrom(passenger, vehicle)?.vehicle, null);
  assert.deepEqual(missingFrom({ ...passenger, registeredAs: '' }, null), [
    "who you're riding with",
  ]);
});

test('says what is missing, in the order of the form', () => {
  const empty = draftProfile({ request: null }, '');
  assert.deepEqual(missingFrom(empty, null), [
    'your name',
    "how you're coming",
    'something about you',
  ]);
});

test('counts a vehicle only with its year, model and color', () => {
  const draft = { ...vehicle, year: '1995' };
  assert.deepEqual(vehicleFrom(draft), vehicle);
  assert.equal(vehicleFrom({ ...draft, year: '95' }), null);
  assert.equal(vehicleFrom({ ...draft, color: ' ' }), null);
});
