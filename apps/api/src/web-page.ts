import { page, SITE_URL } from '../../../packages/shared/src/page.ts';

/** Whether people sign in to the map's website with their account: see wrangler.jsonc. */
export const letsMembersOnMap = ({ MAP_MEMBERS }: { MAP_MEMBERS: string }) =>
  MAP_MEMBERS === 'on';

/** A page on the API, under the website's header and footer. */
export const webPage = (env: Env, title: string, body: string) =>
  page(title, body, {
    site: SITE_URL,
    map: letsMembersOnMap(env) ? env.MAP_URL : undefined,
    commit: env.COMMIT,
  });
