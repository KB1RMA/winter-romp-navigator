const { withInfoPlist } = require('expo/config-plugins');

/**
 * expo-task-manager declares background fetch, which this app never uses, and Apple rejects
 * unused background modes. Listed first in app.json so that it runs after the others.
 */
module.exports = (config) =>
  withInfoPlist(config, (plist) => {
    const modes = plist.modResults.UIBackgroundModes ?? [];
    plist.modResults.UIBackgroundModes = modes.filter(
      (mode) => mode !== 'fetch',
    );

    return plist;
  });
