const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Map label fonts, photo tiles, ground heights and the 3D map's worker are bundled so they work offline.
config.resolver.assetExts.push('pbf', 'bin', 'pmtiles');

module.exports = config;
