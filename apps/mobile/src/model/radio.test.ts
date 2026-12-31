import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Radio, RadioForm } from '@romp/shared';
import { CHANNELS, describeRadio, draftRadio } from './radio.ts';

test('offers every channel but the emergency one', () => {
  assert.equal(CHANNELS.length, 21);
  assert.ok(!CHANNELS.includes(20));
});

test('describes a radio the way people say it', () => {
  const said = (radio: Radio) => describeRadio(radio);
  assert.equal(said({ service: 'gmrs', channel: 7 }), 'GMRS/FRS channel 7');
  assert.equal(said({ service: 'ham', mhz: 146.52 }), '2m ham, 146.520 MHz');
  assert.equal(said({ service: 'ham', mhz: 446 }), '70cm ham, 446.000 MHz');
  assert.equal(said({ service: 'ham', mhz: 146.5625 }), '2m ham, 146.5625 MHz');
});

test('editing starts from what is saved', () => {
  const saved: (Radio | null)[] = [
    null,
    { service: 'gmrs', channel: 7 },
    { service: 'ham', mhz: 146.52 },
    { service: 'ham', mhz: 446.00625 },
  ];
  assert.deepEqual(
    saved.map((radio) => RadioForm.parse(draftRadio(radio))),
    saved,
  );
});
