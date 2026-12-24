/** Where a provider's page returns to. It opens no screen: see app/+native-intent.ts. */
export const SIGNED_IN_URL = 'romp://signed-in';

const SESSION = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/;

/** The session among the cookies the sign-in library collected. */
export const sessionIn = (cookies: string) =>
  SESSION.exec(cookies)?.[1] ?? null;

/**
 * Android also hands the app the address a sign-in returned to, and the session is in it. The
 * sign-in library has it already, so it must not reach the router. If the app was closed
 * meanwhile, that sign-in is lost.
 */
export const routeFor = (path: string, initial: boolean) =>
  /^(romp:\/\/)?\/*signed-in(?![\w-])/.test(path)
    ? initial
      ? '/account'
      : null
    : path;
