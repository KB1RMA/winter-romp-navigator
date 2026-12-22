import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Radio } from '@romp/shared';
import { CHANNELS, describeRadio, draftRadio, readRadio } from './radio.ts';

const ham = (kind: '2m' | '70cm', frequency: string) =>
  readRadio({ kind, channel: 1, frequency });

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

test('checks a typed frequency against its band', () => {
  assert.deepEqual(ham('2m', ' 146.52 '), { service: 'ham', mhz: 146.52 });
  assert.deepEqual(ham('70cm', '446,000'), { service: 'ham', mhz: 446 });
  assert.throws(() => ham('2m', '446'), /from 144 to 148/);
  assert.throws(() => ham('70cm', '462.55'), /from 420 to 450/);
  assert.throws(() => ham('2m', ''), /2m/);
  assert.throws(() => ham('2m', '146.52.0'), /2m/);
});

test('editing starts from what is saved', () => {
  const saved: (Radio | null)[] = [
    null,
    { service: 'gmrs', channel: 7 },
    { service: 'ham', mhz: 146.52 },
    { service: 'ham', mhz: 446.00625 },
  ];
  assert.deepEqual(
    saved.map((radio) => readRadio(draftRadio(radio))),
    saved,
  );
});
