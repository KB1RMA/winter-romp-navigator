import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanNotes, gpxToMap, parseNotes } from './trails.mjs';

const track = (name, desc, lons) =>
  `<trk><name>${name}</name><desc>${desc}</desc><trkseg>${lons
    .map((lon) => `<trkpt lat="44" lon="${lon}"/>`)
    .join('')}</trkseg></trk>`;
const gpx = (body) => `<gpx version="1.1">${body}</gpx>`;

test('reads one-way direction and difficulty from notes', () => {
  assert.deepEqual(parseNotes('One way, hard'), {
    oneWay: true,
    reversed: false,
    difficulty: 'hard',
  });
  assert.deepEqual(parseNotes('one-way reverse'), {
    oneWay: true,
    reversed: true,
    difficulty: null,
  });
  assert.deepEqual(parseNotes('watch for ice'), {
    oneWay: false,
    reversed: false,
    difficulty: null,
  });
});

test('drops what Gaia adds to the notes, and keeps what people wrote', () => {
  assert.equal(cleanNotes('<table>\n<tr><td>Distance</td></tr>\n</table>'), '');
  assert.equal(cleanNotes('Outhouse location.'), '');
  assert.equal(
    cleanNotes('Outhouse location. CROSS ONLY WHEN FROZEN'),
    'CROSS ONLY WHEN FROZEN',
  );
});

test('reversed one-way trails flip their points', () => {
  const { trails } = gpxToMap(gpx(track('A', 'one-way reverse', [-69, -70])));
  assert.deepEqual(trails.features[0].geometry.coordinates, [
    [-70, 44],
    [-69, 44],
  ]);
});

test('merges identical tracks and keeps distinct ones that share a name', () => {
  const { trails } = gpxToMap(
    gpx(
      track('COOPER', '', [-69, -70]) +
        track('S', '', [-69, -70]) +
        track('MUDDY', '', [-1, -2]) +
        track('MUDDY', '', [-3, -4]),
    ),
  );
  assert.deepEqual(
    trails.features.map(({ properties }) => [properties.id, properties.name]),
    [
      ['cooper-s', 'COOPER / S'],
      ['muddy', 'MUDDY'],
      ['muddy-2', 'MUDDY'],
    ],
  );
});
