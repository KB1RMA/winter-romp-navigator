import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
