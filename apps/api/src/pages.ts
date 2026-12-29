import { Hono } from 'hono';

/** The public website, where these pages are now: see apps/site. */
const SITE = 'https://nowhining.me';

/** Where installed apps and earlier links still look. Mounted at the site root, outside `/v1`. */
export const pages = new Hono<{ Bindings: Env }>()
  .get('/privacy', (c) => c.redirect(`${SITE}/privacy`, 301))
  .get('/terms', (c) => c.redirect(`${SITE}/terms`, 301))
  .get('/support', (c) => c.redirect(`${SITE}/support`, 301));
