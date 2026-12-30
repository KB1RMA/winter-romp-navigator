import { passkey } from '@better-auth/passkey';
import type { PasskeyPlatform, SavedPasskey } from '@romp/shared';
import { Hono } from 'hono';
import { GET_MAP_PATH, personPath, requestPath } from '../pages';

/** More than anyone has devices and password managers. */
export const MAX_PASSKEYS = 10;

/** Apple's name for the app: the team and the bundle identifier. */
const appleApp = ({ APPLE_TEAM_ID: team, APNS_TOPIC: bundle }: Env) =>
  team ? `${team}.${bundle}` : null;

/** SHA-256 fingerprints of the certificates the Android app is signed with, as bytes. */
const androidCertificates = ({ ANDROID_CERT_SHA256: list = '' }: Env) =>
  list
    .split(',')
    .map((each) => each.replaceAll(':', '').trim().toUpperCase())
    .filter((each) => /^[0-9A-F]{64}$/.test(each))
    .map((hex) =>
      Uint8Array.from({ length: 32 }, (_, at) =>
        Number.parseInt(hex.slice(at * 2, at * 2 + 2), 16),
      ),
    );

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

/** Where this server is set up to take passkeys from. */
export const passkeyPlatforms = (env: Env): PasskeyPlatform[] => [
  ...(appleApp(env) ? (['ios'] as const) : []),
  ...(androidCertificates(env).length > 0 ? (['android'] as const) : []),
];

/**
 * `origin` is where this server was reached, and its host is the domain passkeys belong to. A
 * passkey made for another domain never works here.
 */
export const passkeyPlugin = (env: Env, origin: string) => {
  const { hostname } = new URL(origin);

  return passkey({
    rpID: hostname,
    rpName: 'No Whining',
    // What a phone says a request came from: our domain on iOS, the app's certificate on Android.
    origin: [
      `https://${hostname}`,
      ...androidCertificates(env).map(
        (bytes) => `android:apk-key-hash:${base64url(bytes)}`,
      ),
    ],
    authenticatorSelection: {
      // Found without typing an address first.
      residentKey: 'required',
      // Face ID, a fingerprint or the screen lock, not only holding the phone.
      userVerification: 'required',
    },
  });
};

export const passkeysOf = async (db: D1Database, userId: string) => {
  const { results } = await db
    .prepare(
      'SELECT "id", "createdAt" FROM "passkey" WHERE "userId" = ? ORDER BY "createdAt"',
    )
    .bind(userId)
    .all<SavedPasskey>();

  return results;
};

export const removePasskey = async (
  db: D1Database,
  userId: string,
  id: string,
) =>
  (await db
    .prepare(
      'DELETE FROM "passkey" WHERE "id" = ? AND "userId" = ? RETURNING "id"',
    )
    .bind(id, userId)
    .first()) !== null;

/**
 * What Apple and Google read to learn that this domain and the app belong together. Without it
 * neither lets the app make or use a passkey here.
 */
export const wellKnown = new Hono<{ Bindings: Env }>().basePath('/.well-known');

wellKnown.get('/apple-app-site-association', (c) => {
  const app = appleApp(c.env);

  return app
    ? c.json({
        webcredentials: { apps: [app] },
        // The links in our emails. Every other page here is for the browser.
        applinks: {
          details: [
            {
              appIDs: [app],
              components: [GET_MAP_PATH, requestPath('*'), personPath('*')].map(
                (path) => ({ '/': path }),
              ),
            },
          ],
        },
      })
    : c.notFound();
});

wellKnown.get('/assetlinks.json', (c) => {
  const certificates = androidCertificates(c.env);
  if (certificates.length === 0) return c.notFound();

  return c.json([
    {
      // The first opens the approval email's link in the app, which app.config.js claims.
      // Google's example for passkeys has both.
      relation: [
        'delegate_permission/common.handle_all_urls',
        'delegate_permission/common.get_login_creds',
      ],
      target: {
        namespace: 'android_app',
        // The same identifier on both kinds of phone.
        package_name: c.env.APNS_TOPIC,
        sha256_cert_fingerprints: certificates.map((bytes) =>
          Array.from(bytes, (byte) =>
            byte.toString(16).padStart(2, '0').toUpperCase(),
          ).join(':'),
        ),
      },
    },
  ]);
});
