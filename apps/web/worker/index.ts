import { createRemoteJWKSet } from 'jose';
import { signedIn } from './access.ts';

type Env = {
  ASSETS: Fetcher;
  /** Secrets, set once per Worker. Without both, nothing is served. */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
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

  return response;
};

export default {
  fetch: async (request, env) => {
    if (env.ACCESS_OFF === 'true') return serve(request, env);
    const { ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: audience } = env;
    if (!teamDomain || !audience)
      return refuse(503, 'Cloudflare Access is not set up for this site yet.');
    const allowed = await signedIn(
      request,
      { teamDomain, audience },
      keysOf(teamDomain),
    );

    return allowed
      ? serve(request, env)
      : refuse(403, 'Sign in through Cloudflare Access to see this map.');
  },
} satisfies ExportedHandler<Env>;
