const { withAndroidManifest } = require('expo/config-plugins');

const CAMERA = 'android.hardware.camera';

/**
 * Asking for the camera makes the Play Store hide the app from devices without a rear one, which
 * some tablets are. It is only for QR codes and photos, and a group code can be typed instead.
 */
module.exports = (config) =>
  withAndroidManifest(config, (android) => {
    const { manifest } = android.modResults;
    const others = (manifest['uses-feature'] ?? []).filter(
      (feature) => feature.$['android:name'] !== CAMERA,
    );
    manifest['uses-feature'] = [
      ...others,
      { $: { 'android:name': CAMERA, 'android:required': 'false' } },
    ];

    return android;
  });
