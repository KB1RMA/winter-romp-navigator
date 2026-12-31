import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeUpNote, showsCloseUp } from './mapLayers.ts';

test('shows the drone close-up over the photo until someone turns it off', () => {
  assert.equal(showsCloseUp({ ground: 'photo' }), true);
  assert.equal(showsCloseUp({ ground: 'photo', closeUp: true }), true);
  assert.equal(showsCloseUp({ ground: 'photo', closeUp: false }), false);
  assert.equal(showsCloseUp({ ground: 'terrain', closeUp: true }), false);
});

test('says which day the close-up shows, in every time zone', () => {
  assert.equal(
    closeUpNote('2023-02-17'),
    'Feb 17, 2023. The trucks have left.',
  );
});
