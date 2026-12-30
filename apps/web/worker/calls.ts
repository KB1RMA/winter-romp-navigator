/**
 * The site's calls to the API, under /api. A browser keeps its session in a cookie that scripts
 * cannot read, so this puts it where the API looks for it.
 */
import { sessionCookie } from './members.ts';

const PREFIX = '/api';

const ID = '[^/]+';

/** Each call the site makes, and nothing else of the API. */
const CALLS: [methods: string, path: string][] = [
  ['GET', '/v1/account'],
  ['GET', '/v1/map'],
  ['GET', `/v1/map/close-up/${ID}`],
  ['GET', '/v1/admin/access-requests'],
  ['POST', `/v1/admin/access-requests/${ID}/(approve|decline)`],
  ['GET', '/v1/admin/users'],
  ['GET', '/v1/admin/roles'],
  ['POST', '/v1/admin/roles/members'],
  ['DELETE', `/v1/admin/roles/members/${ID}`],
  ['GET', '/v1/admin/registrations'],
  ['POST', '/v1/admin/registrations/import'],
  ['PUT|DELETE', `/v1/admin/registrations/${ID}/links/${ID}`],
  ['GET', '/v1/organizer/stats'],
  ['GET', '/v1/organizer/groups'],
  ['POST', `/v1/organizer/groups/${ID}/keep`],
  ['DELETE', `/v1/organizer/groups/${ID}`],
  ['GET', '/v1/organizer/reports/all'],
  ['GET', `/v1/organizer/reports/${ID}/photo`],
  ['POST', `/v1/organizer/reports/${ID}/keep`],
  ['DELETE', `/v1/organizer/reports/${ID}`],
  ['GET|POST', '/v1/organizer/announcements'],
  ['PUT|DELETE', `/v1/organizer/announcements/${ID}`],
  ['GET', '/v1/announcements'],
  ['GET', '/v1/reports'],
  ['PUT|DELETE', `/v1/reports/${ID}`],
  ['GET|PUT', `/v1/reports/${ID}/photo`],
  ['PUT', `/v1/reports/${ID}/(confirmation|flag|block)`],
  ['GET', '/v1/event/groups'],
  ['POST', `/v1/event/groups/${ID}/flag`],
  ['GET', `/v1/groups/${ID}`],
  ['GET', `/v1/groups/${ID}/simulated-members`],
  ['POST', `/v1/groups/${ID}/members`],
  ['DELETE', `/v1/groups/${ID}/members/me`],
];

const ALLOWED = CALLS.map(([methods, path]) => ({
  methods: methods.split('|'),
  path: new RegExp(`^${path}$`),
}));

/** For these the session is who is asking. Elsewhere it goes beside a group's own token. */
const AS_SESSION = /^\/v1\/(account|admin|organizer)(\/|$)/;

export const isCall = ({ url }: Request) =>
  new URL(url).pathname.startsWith(`${PREFIX}/`);

const refuse = (status: number, error: string, reason?: string) =>
  Response.json(
    { error, reason },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );

export const forwardCall = async (
  request: Request,
  api: Pick<Fetcher, 'fetch'>,
) => {
  const url = new URL(request.url);
  const path = url.pathname.slice(PREFIX.length);
  const { method } = request;
  if (
    !ALLOWED.some(
      (call) => call.methods.includes(method) && call.path.test(path),
    )
  )
    return refuse(404, 'Not found');
  // The cookie goes along with requests other sites make, so changes must come from this one.
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin)
    return refuse(403, 'This request did not come from the site.');

  const session = sessionCookie(request);
  const asSession = AS_SESSION.test(path);
  // Answered here: the API counts a missing session as a wrong guess.
  if (asSession && !session) return refuse(401, 'Sign in first', 'sign-in');

  const headers = new Headers(request.headers);
  headers.delete('Cookie');
  headers.delete('X-Session');
  if (asSession) headers.set('Authorization', `Bearer ${session ?? ''}`);
  else if (session) headers.set('X-Session', session);
  url.pathname = path;
  const answer = await api.fetch(
    new Request(url, {
      method,
      headers,
      body: method === 'GET' ? null : request.body,
    }),
  );
  const response = new Response(answer.body, answer);
  response.headers.set('Cache-Control', 'no-store');

  return response;
};
