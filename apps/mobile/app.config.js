const { existsSync } = require('node:fs');
const { join } = require('node:path');

const FIREBASE_FILE = 'google-services.json';

/**
 * Passkeys belong to the server's domain, so the iOS app has to be signed for it. A free
 * developer team cannot sign for any domain: set ROMP_NO_PASSKEYS=1 to build with one.
 */
const withPasskeys = (config) => {
  const host = /^https:\/\/([^/:?#]+)/.exec(
    process.env.EXPO_PUBLIC_API_URL ?? '',
  )?.[1];
  if (!host || process.env.ROMP_NO_PASSKEYS) return config;

  return {
    ...config,
    ios: {
      ...config.ios,
      associatedDomains: [`webcredentials:${host}`],
    },
  };
};

/**
 * Adds to app.json what depends on this computer. The Firebase file that Android notifications
 * need is private, so it is named only where it exists.
 */
module.exports = ({ config: written }) => {
  const config = withPasskeys(written);
  if (existsSync(join(__dirname, FIREBASE_FILE)))
    return {
      ...config,
      android: {
        ...config.android,
        googleServicesFile: `./${FIREBASE_FILE}`,
      },
    };

  // A store build without it would install and run, but never show an announcement.
  if (
    process.env.EAS_BUILD_PROFILE === 'production' &&
    process.env.EAS_BUILD_PLATFORM === 'android'
  )
    throw new Error(
      `apps/mobile/${FIREBASE_FILE} is missing, and this build needs it for notifications`,
    );

  return config;
};
