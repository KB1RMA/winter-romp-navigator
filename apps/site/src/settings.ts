import type { Links } from '@romp/ui';
import { createServerFn } from '@tanstack/react-start';
import { env } from 'cloudflare:workers';

type Settings = { links: Links; supportEmail: string | null };

/** What the pages need from the Worker's settings. The root route loads it for all of them. */
export const readSettings = createServerFn().handler((): Settings => ({
  links: {
    account: `${env.API_URL}/account`,
    map: env.MAP_URL,
    commit: env.COMMIT,
  },
  supportEmail: env.SUPPORT_EMAIL ?? null,
}));
