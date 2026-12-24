const { existsSync } = require('node:fs');
const { join } = require('node:path');

const FIREBASE_FILE = 'google-services.json';

/**
 * Adds to app.json what depends on this computer. The Firebase file that Android notifications
 * need is private, so it is named only where it exists.
 */
module.exports = ({ config }) => {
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
