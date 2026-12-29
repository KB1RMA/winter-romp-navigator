import { describeVehicle, Vehicle } from '@romp/shared';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftFromRegistration, maySuggestVehicle } from './vehicle.ts';

const draft = (year: string, model: string, color: string) => ({
  kind: 'land-rover',
  year,
  model,
  color,
});

test('splits a registration into year, model and color', () => {
  assert.deepEqual(
    draftFromRegistration('1995 discovery Coniston Green'),
    draft('1995', 'Discovery', 'Coniston Green'),
  );
});

test('takes the longest model that fits', () => {
  assert.deepEqual(
    draftFromRegistration('2016 Range Rover Sport black'),
    draft('2016', 'Range Rover Sport', 'black'),
  );
});

test('keeps only the year for a model it does not know', () => {
  assert.deepEqual(
    draftFromRegistration('1972 Lightweight sand'),
    draft('1972', '', ''),
  );
});

test('the longest description still fits what a group accepts', () => {
  const vehicle = Vehicle.parse({
    year: 1995,
    model: 'x'.repeat(40),
    color: 'y'.repeat(30),
  });
  assert.ok(describeVehicle(vehicle).length <= 80);
});

test('asks only where nothing is in progress', () => {
  const idle = { sharing: false, recording: false };
  assert.ok(maySuggestVehicle('/', idle));
  assert.ok(maySuggestVehicle('/account', idle));
  assert.ok(!maySuggestVehicle('/report/new', idle));
  assert.ok(!maySuggestVehicle('/scan', idle));
  assert.ok(!maySuggestVehicle('/', { ...idle, sharing: true }));
  assert.ok(!maySuggestVehicle('/', { ...idle, recording: true }));
});
