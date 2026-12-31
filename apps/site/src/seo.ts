import { SITE_URL } from '../../../packages/shared/src/site.ts';
import cover from './media/hero-1200.jpg';

export const SITE_NAME = 'No Whining';

type Page = {
  path: string;
  title: string;
  description: string;
  /** For the landing page, whose title already names the site. */
  wholeTitle?: boolean;
};

/** The pages search engines should list. sitemap.xml is made from this. */
export const PAGES = ['/', '/privacy', '/terms', '/support'];

/** What search engines and link previews show for a page. */
export const seo = ({ path, title, description, wholeTitle }: Page) => {
  const url = new URL(path, SITE_URL).href;
  const image = new URL(cover, SITE_URL).href;

  return {
    meta: [
      { title: wholeTitle ? title : `${title} - ${SITE_NAME}` },
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: SITE_NAME },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { property: 'og:image', content: image },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '799' },
      {
        property: 'og:image:alt',
        content: 'Trucks at the Winter Romp, seen from above',
      },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: url }],
  };
};
