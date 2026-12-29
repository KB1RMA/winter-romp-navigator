import type { PasskeyPlatform } from '@romp/shared';

/**
 * Whether this build can use a passkey with its server. Both sides have to say so: the server
 * that it vouches for this kind of phone, and on iOS the app that it was signed for the domain.
 */
export const canUsePasskeys = ({
  platform,
  server,
  associatedDomains,
  api,
}: {
  platform: string;
  /** From the server's sign-in options. */
  server: readonly PasskeyPlatform[];
  /** From the iOS app's configuration. */
  associatedDomains: readonly string[];
  /** The API's address. */
  api: string;
}) => {
  if (platform === 'android') return server.includes('android');
  if (platform !== 'ios' || !server.includes('ios')) return false;
  const host = /^https:\/\/([^/:?#]+)/.exec(api)?.[1];

  return (
    host !== undefined && associatedDomains.includes(`webcredentials:${host}`)
  );
};
