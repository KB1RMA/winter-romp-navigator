import { Article, Footer, Header } from '@romp/ui';
import article from '@romp/ui/article.css';
import chrome from '@romp/ui/chrome.css';
import forms from '@romp/ui/forms.css';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SITE_URL } from '../../../packages/shared/src/site.ts';
import { THEME_COLORS, THEME_CSS } from '../../../packages/shared/src/theme.ts';

/** Whether people sign in to the map's website with their account: see wrangler.jsonc. */
export const letsMembersOnMap = ({ MAP_MEMBERS }: { MAP_MEMBERS: string }) =>
  MAP_MEMBERS === 'on';

const STYLES = [THEME_CSS, chrome, article, forms].join('\n');

type PageEnv = {
  MAP_MEMBERS: string;
  MAP_URL: string;
  COMMIT?: string;
};

/**
 * A page on the API, under the website's header and footer. Plain HTML with no scripts. Search
 * engines are kept out: these are only for people signing in.
 */
export const webPage = (env: PageEnv, title: string, body: ReactNode) => {
  const links = {
    site: SITE_URL,
    account: '/account',
    map: letsMembersOnMap(env) ? env.MAP_URL : undefined,
    commit: env.COMMIT,
  };
  const html = renderToStaticMarkup(
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        {THEME_COLORS.map(({ media, color }) => (
          <meta key={media} name="theme-color" media={media} content={color} />
        ))}
        <title>{`${title} - No Whining`}</title>
        <link rel="icon" href={`${SITE_URL}/icon.png`} />
        <style>{STYLES}</style>
      </head>
      <body>
        <Header {...links} />
        <Article title={title}>{body}</Article>
        <Footer {...links} />
      </body>
    </html>,
  );

  return `<!doctype html>${html}`;
};
