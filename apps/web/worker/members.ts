import type { Account } from '../../../packages/shared/src/accounts.ts';

/** Pages and endpoints for signing in, which live on the API. */
const FOR_API = /^\/(account|privacy|terms|support|v1\/auth)(\/|$)/;
/** Set by the API's sign-in library. The prefix is there whenever the site is on HTTPS. */
const SESSION = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/;

export const isForApi = ({ url }: Request) =>
  FOR_API.test(new URL(url).pathname);

export const sessionCookie = (request: Request) =>
  SESSION.exec(request.headers.get('Cookie') ?? '')?.[1];

/** Lets the account page link back here. */
export const toApi = (request: Request) => {
  const headers = new Headers(request.headers);
  headers.set('X-Romp-Map', '1');

  return new Request(request, { headers });
};

/** The same request for the account, with the session where the API looks for it. */
const accountRequest = (request: Request) => {
  const session = sessionCookie(request);
  if (!session) return null;

  return new Request(new URL('/v1/account', request.url), {
    headers: {
      Authorization: `Bearer ${session}`,
      'CF-Connecting-IP': request.headers.get('CF-Connecting-IP') ?? '',
    },
  });
};

/**
 * Whether someone may see the map here: the same people the API lets in. Worked out from what
 * it sends, not from `access`, so that an older API cannot open the map while both deploy.
 */
export const isMember = ({
  administrator,
  roles = [],
  registrations,
  request,
}: Pick<Account, 'administrator' | 'roles' | 'registrations' | 'request'>) =>
  administrator ||
  roles.length > 0 ||
  registrations.length > 0 ||
  request?.status === 'approved';

/** `unknown` when the API could not say, which must not read as a no. */
export type Visitor = 'member' | 'stranger' | 'signed-out' | 'unknown';

const ask = async (asking: Request, api: Pick<Fetcher, 'fetch'>) => {
  const response = await api.fetch(asking);
  if (response.status === 401) return 'signed-out';
  if (!response.ok) return 'unknown';

  return isMember(await response.json<Account>()) ? 'member' : 'stranger';
};

/** One page is dozens of files, so they do not each ask again. */
const REMEMBER_MS = 60_000;
const MAX_REMEMBERED = 1000;
const members = new Map<string, number>();

const remember = (session: string, until: number) => {
  // Never large in practice: this only keeps it from growing without end.
  if (members.size >= MAX_REMEMBERED) members.clear();
  members.set(session, until);
};

/** Opening the page always asks, so signing out takes effect there at once. */
export const visitorOf = async (
  request: Request,
  api: Pick<Fetcher, 'fetch'>,
  now = Date.now(),
): Promise<Visitor> => {
  const asking = accountRequest(request);
  if (!asking) return 'signed-out';
  const session = asking.headers.get('Authorization') ?? '';
  const opening = request.headers.get('Sec-Fetch-Mode') === 'navigate';
  if (!opening && (members.get(session) ?? 0) > now) return 'member';

  const visitor = await ask(asking, api);
  if (visitor === 'member') remember(session, now + REMEMBER_MS);
  else members.delete(session);

  return visitor;
};
