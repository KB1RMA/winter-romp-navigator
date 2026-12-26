const {
  AndroidConfig,
  withAndroidColors,
  withAndroidColorsNight,
} = require('expo/config-plugins');
const palette = require('../src/components/palette.json');

/** Android puts the alpha first. */
const toAndroid = (hex) =>
  hex.length === 9 ? `#${hex.slice(7)}${hex.slice(1, 7)}` : hex;

const assign = (xml, scheme) =>
  Object.entries(palette).reduce(
    (result, [name, value]) =>
      AndroidConfig.Colors.assignColorValue(result, {
        name: `romp_${name}`,
        value: toAndroid(value[scheme]),
      }),
    xml,
  );

/** The app's light and dark colors, as Android resources. */
module.exports = (config) =>
  withAndroidColorsNight(
    withAndroidColors(config, (mod) => ({
      ...mod,
      modResults: assign(mod.modResults, 'light'),
    })),
    (mod) => ({ ...mod, modResults: assign(mod.modResults, 'dark') }),
  );
