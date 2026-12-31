import release from '../../../.release-please-manifest.json' with { type: 'json' };

/** The public website: apps/site. */
export const SITE_URL = 'https://nowhining.me';

export const REPOSITORY_URL = 'https://github.com/KB1RMA/winter-romp-navigator';

/** Where people register for the event, which is what gets them approved. */
export const EVENT_URL = 'https://winterromp.me';

/** The version the API, web map and website share. */
export const SERVICES_VERSION = release['.'];
