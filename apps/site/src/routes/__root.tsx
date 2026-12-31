import '@romp/ui/chrome.css';
import '@romp/ui/article.css';
import { Article, Footer, Header } from '@romp/ui';
import { createRootRoute, HeadContent, Outlet } from '@tanstack/react-router';
import {
  THEME_COLORS,
  THEME_CSS,
} from '../../../../packages/shared/src/theme.ts';
import { SITE_NAME } from '../seo';
import { readSettings } from '../settings';

const Missing = () => (
  <Article title="Page not found">
    <p>There is nothing at this address.</p>
    <p>
      <a href="/">Go to the home page</a>
    </p>
  </Article>
);

const Document = () => {
  const { links } = Route.useLoaderData();

  return (
    <html lang="en">
      <head>
        {THEME_COLORS.map(({ media, color }) => (
          // Not in the route's own list, which keeps only one tag of each name.
          <meta key={media} name="theme-color" media={media} content={color} />
        ))}
        <HeadContent />
      </head>
      <body>
        <Header {...links} />
        <Outlet />
        <Footer {...links} />
        {/* No <Scripts />: nothing here needs any. See render.tsx. */}
      </body>
    </html>
  );
};

export const Route = createRootRoute({
  loader: () => readSettings(),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: SITE_NAME },
    ],
    links: [{ rel: 'icon', href: '/icon.png' }],
    styles: [{ children: THEME_CSS }],
  }),
  component: Document,
  notFoundComponent: Missing,
});
