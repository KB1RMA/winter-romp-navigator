import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MapPack } from '../packages/shared/src/map.ts';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

// The app refuses a pack that fails this, so the script must never build one.
test('the build script writes a pack the app can read', () => {
  execFileSync(process.execPath, [path('./build-trails.mjs')], {
    stdio: 'ignore',
  });
  const pack = MapPack.parse(
    JSON.parse(readFileSync(path('../data/romp-pack.json'), 'utf8')),
  );
  assert.ok(pack.trails.features.length > 0);
  assert.ok(pack.network.trails.length > 0);
});

// Without the drives, a trail whose direction is disputed would get a firm arrow.
test('refuses to publish a map with any of its sources missing', () => {
  const folder = mkdtempSync(join(tmpdir(), 'romp-map-'));

  try {
    cpSync(path('.'), join(folder, 'scripts'), { recursive: true });
    symlinkSync(path('../node_modules'), join(folder, 'node_modules'));
    mkdirSync(join(folder, 'data'));
    cpSync(path('../data/sample.gpx'), join(folder, 'data/romp.gpx'));
    cpSync(path('../data/sample.gpx'), join(folder, 'data/sample.gpx'));
    ['traced', '2021', '2022', '2023'].forEach((name) => {
      writeFileSync(
        join(folder, `data/romp-${name}.geojson`),
        '{"features":[]}',
      );
    });
    cpSync(path('../data/sample.gpx'), join(folder, 'data/romp-2025.gpx'));
    writeFileSync(join(folder, 'data/romp-directions.json'), '{}');
    writeFileSync(join(folder, 'data/romp-removed.json'), '[]');
    const build = () =>
      execFileSync(
        process.execPath,
        [join(folder, 'scripts/build-trails.mjs')],
        { env: { ...process.env, ROMP_MAP_REQUIRED: '1' }, stdio: 'pipe' },
      );
    assert.throws(build, /Missing from data\/: romp-drives\.geojson/);
    // With every file there, the made-up map is still not the real one.
    writeFileSync(join(folder, 'data/romp-drives.geojson'), '{"features":[]}');
    assert.throws(build, /made-up sample/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
