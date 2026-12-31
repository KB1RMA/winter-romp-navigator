const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { readCommit } = require('../../scripts/commit.cjs');

const FIREBASE_FILE = 'google-services.json';

/** Opens the approval email's link in the app. Android checks with the server that it may. */
const androidLinks = (host) => [
  {
    action: 'VIEW',
    autoVerify: true,
    data: [{ scheme: 'https', host, path: '/get-map' }],
    category: ['BROWSABLE', 'DEFAULT'],
  },
];

/**
 * Passkeys and the approval email's link belong to the server's domain, so the iOS app has to be
 * signed for it. A free developer team cannot sign for any domain: set ROMP_NO_PASSKEYS=1 to
 * build with one. The email's link then opens a page with a button instead.
 */
const withDomain = (written) => {
  const host = /^https:\/\/([^/:?#]+)/.exec(
    process.env.EXPO_PUBLIC_API_URL ?? '',
  )?.[1];
  if (!host) return written;
  const config = {
    ...written,
    android: { ...written.android, intentFilters: androidLinks(host) },
  };
  if (process.env.ROMP_NO_PASSKEYS) return config;

  return {
    ...config,
    ios: {
      ...config.ios,
      associatedDomains: [`webcredentials:${host}`, `applinks:${host}`],
    },
  };
};

/**
 * The stores tell builds apart by these numbers, not by the version. EAS counts its own: see
 * docs/releases.md.
 */
const withBuildNumbers = (written) => {
  const { ROMP_VERSION_CODE: code, ROMP_BUILD_NUMBER: build } = process.env;

  return {
    ...written,
    ...(code && {
      android: { ...written.android, versionCode: Number(code) },
    }),
    ...(build && { ios: { ...written.ios, buildNumber: build } }),
  };
};

/** So that About can say which code a build came from. */
const withCommit = (written) => ({
  ...written,
  extra: { ...written.extra, commit: readCommit() },
});

/**
 * Adds to app.json what depends on this computer. The Firebase file that Android notifications
 * need is private, so it is named only where it exists.
 */
module.exports = ({ config: written }) => {
  const config = withCommit(withBuildNumbers(withDomain(written)));
  if (existsSync(join(__dirname, FIREBASE_FILE)))
    return {
      ...config,
      android: {
        ...config.android,
        googleServicesFile: `./${FIREBASE_FILE}`,
      },
    };

  // A released build without it would install and run, but never show an announcement.
  if (
    process.env.ROMP_PUSH_REQUIRED ||
    (process.env.EAS_BUILD_PROFILE === 'production' &&
      process.env.EAS_BUILD_PLATFORM === 'android')
  )
    throw new Error(
      `apps/mobile/${FIREBASE_FILE} is missing, and this build needs it for notifications`,
    );

  return config;
};
