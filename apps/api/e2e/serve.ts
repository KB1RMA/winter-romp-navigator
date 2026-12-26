// Starts a server for end-to-end tests with an empty database: `api` on 8788, or `map` on 8789.
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;
const map = process.argv[2] === 'map';
const state = join(here, '../.wrangler', map ? 'e2e-map' : 'e2e');
const api = ['-c', join(here, 'wrangler.jsonc')];
const persist = ['--persist-to', state];

const database = (...args: string[]) => {
  const { status } = spawnSync(
    'npx',
    ['wrangler', 'd1', ...args, '--local', ...api, ...persist],
    { stdio: 'inherit', env: { ...process.env, CI: '1' } },
  );
  if (status !== 0) process.exit(status ?? 1);
};

rmSync(state, { recursive: true, force: true });
database('migrations', 'apply', 'DB');
database(
  'execute',
  'DB',
  '--command',
  "INSERT INTO role_members (email, role_id, added_at) VALUES ('admin@gmail.com', 'admin', 0)",
);

const server = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    ...(map ? ['-c', join(here, 'map.wrangler.jsonc')] : []),
    ...api,
    ...persist,
    '--ip',
    '127.0.0.1',
    '--port',
    map ? '8789' : '8788',
    '--inspector-port',
    map ? '9239' : '9238',
  ],
  { stdio: 'inherit' },
);
['SIGINT', 'SIGTERM'].forEach((signal) => {
  process.on(signal, () => {
    server.kill();
  });
});
server.on('exit', (code) => {
  process.exit(code ?? 0);
});
