import { createRemoteJWKSet } from 'jose';
import { signedIn } from './access.ts';
import { forwardCall, isCall } from './calls.ts';
import { isForApi, toApi, type Visitor, visitorOf } from './members.ts';

type Env = {
  ASSETS: Fetcher;
  /** Secrets, set once per Worker. Without both, nothing is served. */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /**
   * "on" also lets in registered and approved people, and administrators, who sign in the way
   * they do in the app. Needs API, a service binding to that Worker. See docs/web.md.
   */
  MEMBERS?: string;
  API?: Fetcher;
  /** Only `npm run preview` sets this. Never put it in wrangler.jsonc. */
  ACCESS_OFF?: string;
};

const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Kept between requests, so the signing keys are not fetched for every file. */
const keysOf = (teamDomain: string) => {
  const known = keySets.get(teamDomain);
  if (known) return known;
  const keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', teamDomain));
  keySets.set(teamDomain, keys);

  return keys;
};

const refuse = (status: number, message: string) =>
  new Response(message, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });

/** The map's files, kept out of shared caches and search engines. */
const serve = async (request: Request, env: Env) => {
  const found = await env.ASSETS.fetch(request);
  const built = new URL(request.url).pathname.startsWith('/assets/');
  // A missing file answers with the page. The app would take that for a picture, so say it is missing.
  if (built && found.headers.get('Content-Type')?.startsWith('text/html'))
    return refuse(404, 'This file is gone. Reload the page.');
  const response = new Response(found.body, found);
  // Built files carry a hash in their name, so they never change.
  const fixed = response.ok && built;
  response.headers.set(
    'Cache-Control',
    fixed ? 'private, max-age=31536000, immutable' : 'private, no-cache',
  );
  response.headers.set('X-Robots-Tag', 'noindex');
  // Nobody else's page may frame this one and trick an administrator into pressing things.
  response.headers.set('X-Frame-Options', 'DENY');

  return response;
};

/** For someone who may see the site: signing in, the site's calls to the API, or a file. */
const open = async (request: Request, env: Env) => {
  const { API: api } = env;
  if (isCall(request))
    return api
      ? forwardCall(request, api)
      : refuse(503, 'This site is not connected to the server yet.');

  return api && isForApi(request)
    ? api.fetch(toApi(request))
    : serve(request, env);
};

const allowedByAccess = async (request: Request, env: Env) => {
  const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: audience } = env;

  return teamDomain && audience
    ? signedIn(request, { teamDomain, audience }, keysOf(teamDomain))
    : false;
};

/** Says where a signed-out visitor was going, so that signing in can take them there. */
const accountAddress = ({ url }: Request, visitor: Visitor) => {
  const { pathname, search } = new URL(url);
  const address = new URL('/account', url);
  if (visitor === 'signed-out')
    address.searchParams.set('to', `${pathname}${search}`);

  return address.href;
};

const forMembers = async (request: Request, env: Env, api: Fetcher) => {
  if (isForApi(request)) return api.fetch(toApi(request));
  const visitor = await visitorOf(request, api);
  if (visitor === 'member') return open(request, env);
  if (visitor === 'unknown')
    return refuse(503, 'Could not check your account. Try again in a minute.');
  // The account page signs people in, and asks for or explains the approval they still need.
  if (request.headers.get('Sec-Fetch-Mode') === 'navigate')
    return Response.redirect(accountAddress(request, visitor), 303);

  return visitor === 'stranger'
    ? refuse(403, 'Your account is waiting for approval.')
    : refuse(403, 'Sign in to see this map.');
};

export default {
  fetch: async (request, env) => {
    if (env.ACCESS_OFF === 'true') return open(request, env);
    if (await allowedByAccess(request, env)) return open(request, env);
    if (env.MEMBERS === 'on' && env.API)
      return forMembers(request, env, env.API);

    return env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD
      ? refuse(403, 'Sign in through Cloudflare Access to see this map.')
      : refuse(503, 'Cloudflare Access is not set up for this site yet.');
  },
} satisfies ExportedHandler<Env>;
