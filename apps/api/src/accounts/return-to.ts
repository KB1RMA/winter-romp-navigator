/** Where someone was going on the map's website when it sent them to sign in. */
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

const COOKIE = 'romp-return-to';
const PATH = '/account';
const MINUTES = 15;

/**
 * A full address on this site, or null. Anyone can make a link with one, so it must not lead
 * to another site, or back to these pages.
 */
export const safeReturn = (to: string, origin: string) => {
  if (!to.startsWith('/') || !URL.canParse(to, origin)) return null;
  const url = new URL(to, origin);

  return url.origin === origin && !/^\/(account|v1)(\/|$)/.test(url.pathname)
    ? `${origin}${url.pathname}${url.search}`
    : null;
};

export const rememberReturn = (c: Context, to: string) => {
  setCookie(c, COOKIE, to, {
    path: PATH,
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    maxAge: MINUTES * 60,
  });
};

/** Forgets it too, so the account page can be opened afterward. */
export const takeReturn = (c: Context, origin: string) => {
  const to = getCookie(c, COOKIE);
  if (to === undefined) return null;
  deleteCookie(c, COOKIE, { path: PATH });

  return safeReturn(to, origin);
};
