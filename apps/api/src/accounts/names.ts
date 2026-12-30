/** The most that the request to join takes: see `AskForAccess`. */
const MAX_LENGTH = 80;

/** First and last, or whichever of them there is. */
export const fullName = (...parts: unknown[]) =>
  parts
    .filter((part): part is string => typeof part === 'string')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, MAX_LENGTH)
    // Half of a character, which the cut can leave, cannot go in a cookie.
    .replace(/\p{Surrogate}/gu, '')
    .trim();

/**
 * Apple sends a name once, beside its answer and not in its token, and posts it from its own
 * page. The library would carry it on in an address, which ends up in logs, so it goes in a
 * cookie for the one step between.
 */
const APPLE_COOKIE = '__Secure-apple-name';
const APPLE_COOKIE_SECONDS = 60;

/** `path` is Apple's callback, so that the name is sent nowhere else. */
const cookie = (path: string, value: string, seconds: number) =>
  `${APPLE_COOKIE}=${value}; Max-Age=${String(seconds)}; Path=${path}; HttpOnly; Secure; SameSite=Lax`;

/** Empty for a value we did not write. */
const decoded = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
};

const nameIn = (user: string | null) => {
  try {
    const { name } = JSON.parse(user ?? '') as {
      name?: { firstName?: unknown; lastName?: unknown };
    };

    return fullName(name?.firstName, name?.lastName);
  } catch {
    return '';
  }
};

/** Takes what Apple posted about the person out of its answer, and keeps only the name. */
export const holdAppleName = async (request: Request) => {
  const answer = new URLSearchParams(await request.text());
  const name = nameIn(answer.get('user'));
  answer.delete('user');
  const headers = new Headers(request.headers);
  headers.delete('content-length');

  const { pathname } = new URL(request.url);

  return {
    request: new Request(request.url, {
      method: 'POST',
      headers,
      body: answer.toString(),
    }),
    // With no name, this removes one left from an earlier answer, which may be someone else's.
    setCookie: name
      ? cookie(pathname, encodeURIComponent(name), APPLE_COOKIE_SECONDS)
      : cookie(pathname, '', 0),
  };
};

/** Gives the library the name held for it, in a request that goes nowhere else. */
export const withAppleName = (request: Request) => {
  const held = (request.headers.get('Cookie') ?? '')
    .split(';')
    .map((each) => each.trim())
    .find((each) => each.startsWith(`${APPLE_COOKIE}=`))
    ?.slice(APPLE_COOKIE.length + 1);
  if (!held) return { request, setCookie: null };
  const url = new URL(request.url);
  url.searchParams.set(
    'user',
    JSON.stringify({ name: { firstName: decoded(held) } }),
  );

  return {
    request: new Request(url, request),
    setCookie: cookie(url.pathname, '', 0),
  };
};
