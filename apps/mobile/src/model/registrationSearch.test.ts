import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RegistrationDetails } from '@romp/shared';
import { findRegistrations } from './registrationSearch.ts';

const registration = (
  id: number,
  name: string,
  vehicle: string,
): RegistrationDetails => ({
  id,
  year: 2027,
  entryId: String(id),
  name,
  vehicle,
  partySize: 2,
  email: `${name.replace(/ .*/, '').toLowerCase()}@example.com`,
  users: [],
});
const all = [
  registration(1, 'Pat Lee', '1995 Discovery Green'),
  registration(2, 'Sam Roe', '1967 Series IIA'),
];
const ids = (typed: string, person: string) =>
  findRegistrations(all, typed, person).map(({ id }) => id);

test('suggests registrations that share a name', () => {
  assert.deepEqual(ids('', 'Alex LEE'), [1]);
  assert.deepEqual(ids('', 'Al P'), []);
});

test('finds every word typed in the name, address or vehicle', () => {
  assert.deepEqual(ids('sam series', 'Alex Lee'), [2]);
  assert.deepEqual(ids('pat@example', 'Alex Lee'), [1]);
  assert.deepEqual(ids('sam discovery', 'Alex Lee'), []);
});
