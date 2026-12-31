import { page, SITE_URL } from '../../../packages/shared/src/page.ts';
import { letsMembersOnMap } from './accounts/notices';

/** A page on the API, under the website's header and footer. */
export const webPage = (env: Env, title: string, body: string) =>
  page(title, body, {
    site: SITE_URL,
    map: letsMembersOnMap(env) ? env.MAP_URL : undefined,
  });
