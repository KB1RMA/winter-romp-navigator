/**
 * Packs data/elevation.bin for the app's 3D view: `npm run heights`, after `uv run scripts/terrain.py`.
 *
 * Public survey data only, so both files are committed. See docs/terrain.md > In the app.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { readCentimeters } from './elevation.mjs';

/** The survey is good to about 10 cm, so finer steps would only store noise. */
const STEP_CM = 10;

const { source, rows, columns, ...box } = JSON.parse(
  readFileSync('data/elevation.json', 'utf8'),
);
const centimeters = readCentimeters(
  readFileSync('data/elevation.bin'),
  rows,
  columns,
);
const lowest = centimeters.reduce((low, value) => Math.min(low, value));
const steps = centimeters.map((value) =>
  Math.round((value - lowest) / STEP_CM),
);

// Ground is mostly a smooth slope, so what is left after guessing each cell from its neighbors is close to zero.
const surprises = steps.map((step, index) => {
  const left = index % columns === 0 ? 0 : steps[index - 1];
  const above = index < columns ? 0 : steps[index - columns];
  const corner =
    index % columns === 0 || index < columns ? 0 : steps[index - columns - 1];

  return (step - (left + above - corner)) & 0xffff;
});
// Low bytes first, then high bytes: alike bytes next to each other pack smaller.
const packed = deflateSync(
  Buffer.concat([
    Uint8Array.from(surprises, (value) => value & 0xff),
    Uint8Array.from(surprises, (value) => value >> 8),
  ]),
  { level: 9 },
);

writeFileSync('apps/mobile/assets/map/heights.bin', packed);
writeFileSync(
  'apps/mobile/src/data/heights.json',
  `${JSON.stringify({ source, ...box, rows, columns, lowest: lowest / 100, step: STEP_CM / 100 }, null, 2)}\n`,
);
console.log(`Heights: ${Math.round(packed.length / 1024)} KB`);
