const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Map label fonts are bundled so trail names work offline.
config.resolver.assetExts.push('pbf');

module.exports = config;
