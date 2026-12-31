import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { SITE_URL } from '../../../packages/shared/src/site.ts';
import { webPage } from './web-page';

/**
 * Where the approval email leads. The app opens it by itself where it was built to: see
 * apps/mobile/app.config.js. Everyone else gets this page, whose button opens the app.
 */
export const GET_MAP_PATH = '/get-map';

/**
 * Where an administrator's email leads for one person. The paths are the app's own screens, so
 * it opens them by itself where it was built to. A browser is sent on to the website.
 */
export const requestPath = (userId: string) => `/organizer/requests/${userId}`;
export const personPath = (userId: string) => `/organizer/people/${userId}`;

const getMap = (env: Env) =>
  webPage(
    env,
    'Download your trail map',
    <>
      <p>
        Your account is approved. One step is left: download the trail map to
        your device while you have a signal. There may be none on the trails.
      </p>
      <a className="button" href="romp://get-map">
        Open the app
      </a>
      <p>
        This needs the phone or tablet that has the No Whining app. If the
        button does nothing, open the app yourself: it asks you to download the
        map.
      </p>
    </>,
  );

/** Where installed apps, emails and earlier links look. Mounted at the site root, outside `/v1`. */
export const pages = new Hono<{ Bindings: Env }>()
  .get('/privacy', (c) => c.redirect(`${SITE_URL}/privacy`, 301))
  .get('/terms', (c) => c.redirect(`${SITE_URL}/terms`, 301))
  .get('/support', (c) => c.redirect(`${SITE_URL}/support`, 301))
  .get(requestPath(':userId'), (c) =>
    c.redirect(
      `${c.env.MAP_URL}/organizer/requests?who=${encodeURIComponent(c.req.param('userId') ?? '')}`,
    ),
  )
  .get(personPath(':userId'), (c) =>
    c.redirect(`${c.env.MAP_URL}/organizer/people`),
  )
  .get(
    GET_MAP_PATH,
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'none'"],
        styleSrc: ["'unsafe-inline'"],
        imgSrc: [SITE_URL],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
      },
    }),
    (c) => c.html(getMap(c.env)),
  );
