import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { readElevation } from './elevation.mjs';

test('reads heights between cells, and nothing outside the grid', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'elevation-'));
  t.after(() => {
    rmSync(folder, { recursive: true });
  });
  const [header, grid] = [join(folder, 'grid.json'), join(folder, 'grid.bin')];
  writeFileSync(
    header,
    JSON.stringify({
      west: 0,
      south: 0,
      east: 2,
      north: 2,
      rows: 2,
      columns: 2,
    }),
  );
  // Rows from the north: 10 m and 12 m, then 20 m and 22 m.
  writeFileSync(
    grid,
    deflateSync(Buffer.from(new Int16Array([1000, 200, 2000, 200]).buffer)),
  );
  const elevationAt = readElevation(header, grid);
  assert.equal(elevationAt([0.5, 1.5]), 10);
  assert.equal(elevationAt([1, 1]), 16);
  assert.equal(elevationAt([3, 1]), null);
  assert.equal(readElevation(join(folder, 'none'), grid)([1, 1]), null);
});
