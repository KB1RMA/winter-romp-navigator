import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AnnouncementForm,
  AskForAccess,
  EmailForm,
  GiveRole,
  GroupCode,
  GroupForm,
  missingFrom,
  type ProfileFields,
  ProfileForm,
  RadioForm,
  ReportForm,
  VehicleForm,
  WatchForm,
} from './index.ts';

const vehicle = {
  kind: 'land-rover',
  year: '1995',
  model: 'Discovery',
  color: 'green',
} as const;
const complete: ProfileFields = {
  name: ' Pat Lee ',
  attending: 'registered',
  registeredAs: 'Pat Lee',
  vehicle,
  message: 'Third Romp, from Bangor',
};
const empty: ProfileFields = {
  name: '',
  attending: '',
  registeredAs: '',
  vehicle: { kind: 'land-rover', year: '', model: '', color: '' },
  message: '',
};

const messageOf = (
  schema: {
    safeParse: (value: unknown) => {
      error?: { issues: { message: string }[] } | undefined;
    };
  },
  value: unknown,
) => schema.safeParse(value).error?.issues[0]?.message;

test('a complete request is one the API accepts', () => {
  const request = ProfileForm.parse(complete);
  assert.deepEqual(request, {
    ...complete,
    name: 'Pat Lee',
    vehicle: { ...vehicle, year: 1995 },
  });
  assert.deepEqual(AskForAccess.parse(request), request);
});

test('sends a request only once all of it is there', () => {
  [
    { message: ' ' },
    { attending: '' },
    { attending: 'not-yet' },
    { vehicle: empty.vehicle },
  ].forEach((changes) => {
    assert.ok(!ProfileForm.safeParse({ ...complete, ...changes }).success);
  });
});

test('asks passengers who they ride with instead of what they drive', () => {
  const passenger = {
    ...complete,
    attending: 'passenger',
    vehicle: empty.vehicle,
  } as const;
  assert.equal(ProfileForm.parse(passenger).vehicle, null);
  assert.deepEqual(missingFrom({ ...passenger, registeredAs: '' }), [
    'who you’re riding with',
  ]);
});

test('says what is missing, in the order of the form', () => {
  assert.deepEqual(missingFrom(empty), [
    'your name',
    'how you’re coming',
    'how the organizers would know you',
  ]);
  assert.deepEqual(missingFrom({ ...empty, attending: 'registered' }), [
    'your name',
    'the name on your registration',
    'your vehicle’s model',
    'your vehicle’s year (four digits)',
    'your vehicle’s color',
    'how the organizers would know you',
  ]);
  assert.deepEqual(missingFrom(complete), []);
});

test('takes a vehicle only with its model, color and a year the API accepts', () => {
  assert.deepEqual(VehicleForm.parse(vehicle), { ...vehicle, year: 1995 });
  [{ year: '95' }, { year: '1901' }, { color: ' ' }, { model: '' }].forEach(
    (changes) => {
      assert.ok(!VehicleForm.safeParse({ ...vehicle, ...changes }).success);
    },
  );
});

test('reads typed group codes and explains bad ones', () => {
  assert.equal(GroupCode.parse(' abc234 '), 'ABC234');
  assert.match(messageOf(GroupCode, 'ABC10L') ?? '', /never 0, O, 1/);
  assert.deepEqual(WatchForm.parse({ code: 'abc234', name: ' Lee ' }), {
    code: 'ABC234',
    name: 'Lee',
  });
});

test('checks a typed frequency against its band', () => {
  const ham = (kind: '2m' | '70cm', frequency: string) => ({
    kind,
    channel: 1,
    frequency,
  });
  assert.deepEqual(RadioForm.parse(ham('2m', ' 146.52 ')), {
    service: 'ham',
    mhz: 146.52,
  });
  assert.deepEqual(RadioForm.parse(ham('70cm', '446,000')), {
    service: 'ham',
    mhz: 446,
  });
  assert.match(messageOf(RadioForm, ham('2m', '446')) ?? '', /144 to 148/);
  assert.match(messageOf(RadioForm, ham('70cm', '462.55')) ?? '', /420 to 450/);
  assert.match(messageOf(RadioForm, ham('2m', '')) ?? '', /2m/);
  assert.match(messageOf(RadioForm, ham('2m', '146.52.0')) ?? '', /2m/);
});

test('keeps groups off the emergency channel', () => {
  const group = (channel: number) => ({
    name: 'Series trucks',
    tag: '',
    radio: { kind: 'gmrs', channel, frequency: '' },
  });
  assert.deepEqual(GroupForm.parse(group(7)).radio, {
    service: 'gmrs',
    channel: 7,
  });
  assert.ok(!GroupForm.safeParse(group(20)).success);
});

test('says what is wrong in words', () => {
  assert.equal(
    messageOf(EmailForm, { email: 'pat' }),
    'Enter an email address, such as pat@example.com',
  );
  assert.equal(
    messageOf(GiveRole, { email: '', role: 'admin' }),
    'Enter an email address, such as pat@example.com',
  );
  assert.equal(
    messageOf(AnnouncementForm, { title: ' ', body: '' }),
    'Enter a title',
  );
  assert.equal(
    messageOf(WatchForm, { code: 'ABC234', name: '' }),
    'Enter a name',
  );
  assert.equal(
    messageOf(ReportForm, { condition: '', minutesAgo: 0, note: '' }),
    'Choose what it was like',
  );
});
