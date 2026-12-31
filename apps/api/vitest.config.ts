import { generateKeyPairSync, type KeyPairKeyObjectResult } from 'node:crypto';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { unstable_readConfig as readConfig } from 'wrangler';

// Throwaway keys, in the formats Apple and Google hand out.
const pems = ({ privateKey, publicKey }: KeyPairKeyObjectResult) => ({
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
});
const apple = pems(generateKeyPairSync('ec', { namedCurve: 'P-256' }));
const google = pems(generateKeyPairSync('rsa', { modulusLength: 2048 }));

export default defineConfig({
  // GitHub's shared runners can stall every file for several seconds. A real hang still fails.
  test: {
    testTimeout: 20_000,
    // Off unless a run asks for it. The paths in the report are the repository's.
    coverage: {
      provider: 'istanbul',
      include: ['src/**'],
      reporter: [['lcovonly', { projectRoot: '../..' }]],
      reportsDirectory: '../../coverage/api',
    },
  },
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          SIMULATION: 'on',
          REAL_EVENT_VARS: readConfig({ config: './wrangler.jsonc' }).vars,
          AUTH_SECRET: 'test-secret-that-is-long-enough-to-use',
          APNS_KEY: apple.privateKey,
          APNS_KEY_ID: 'TESTKEY123',
          APNS_TEAM_ID: 'TESTTEAM12',
          TEST_SIGN_IN_KEY: apple.privateKey,
          FCM_SERVICE_ACCOUNT: JSON.stringify({
            project_id: 'test-project',
            client_email: 'push@test-project.example',
            private_key: google.privateKey,
          }),
          TEST_APPLE_PUBLIC_KEY: apple.publicKey,
          TEST_GOOGLE_PUBLIC_KEY: google.publicKey,
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
        },
      },
    })),
  ],
});
