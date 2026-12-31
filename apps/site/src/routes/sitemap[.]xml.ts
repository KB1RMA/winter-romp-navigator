import { createFileRoute } from '@tanstack/react-router';
import { SITE_URL } from '../../../../packages/shared/src/site.ts';
import { PAGES } from '../seo';

const sitemap = () =>
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((path) => `<url><loc>${new URL(path, SITE_URL).href}</loc></url>`).join('\n')}
</urlset>
`;

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () =>
        new Response(sitemap(), {
          headers: { 'Content-Type': 'application/xml; charset=utf-8' },
        }),
    },
  },
});
