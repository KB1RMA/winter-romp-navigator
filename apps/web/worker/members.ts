import type { Account } from '../../../packages/shared/src/accounts.ts';

/** Pages and endpoints for signing in, which live on the API. */
const FOR_API = /^\/(account|privacy|terms|support|v1\/auth)(\/|$)/;
/** Set by the API's sign-in library. The prefix is there whenever the site is on HTTPS. */
const SESSION = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/;

export const isForApi = ({ url }: Request) =>
  FOR_API.test(new URL(url).pathname);

/** Lets the account page link back here. */
export const toApi = (request: Request) => {
  const headers = new Headers(request.headers);
  headers.set('X-Romp-Map', '1');

  return new Request(request, { headers });
};

/** The same request for the account, with the session where the API looks for it. */
const accountRequest = (request: Request) => {
  const session = SESSION.exec(request.headers.get('Cookie') ?? '')?.[1];
  if (!session) return null;

  return new Request(new URL('/v1/account', request.url), {
    headers: {
      Authorization: `Bearer ${session}`,
      'CF-Connecting-IP': request.headers.get('CF-Connecting-IP') ?? '',
    },
  });
};

/**
 * Whether someone may see the map here. Stricter than the app, whose server can be open to
 * everyone with the event code: the map is private until the organizer says otherwise.
 */
export const isMember = ({
  administrator,
  registrations,
  request,
}: Pick<Account, 'administrator' | 'registrations' | 'request'>) =>
  administrator || registrations.length > 0 || request?.status === 'approved';

export type Visitor = 'member' | 'stranger' | 'signed-out';

export const visitorOf = async (
  request: Request,
  api: Pick<Fetcher, 'fetch'>,
): Promise<Visitor> => {
  const asking = accountRequest(request);
  if (!asking) return 'signed-out';
  const response = await api.fetch(asking);
  if (response.status === 401) return 'signed-out';
  if (!response.ok) return 'stranger';

  return isMember(await response.json<Account>()) ? 'member' : 'stranger';
};
