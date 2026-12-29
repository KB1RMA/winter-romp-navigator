import { video } from './media.ts';
import { render, type Settings } from './pages.ts';

const html = (body: string) =>
  new Response(body, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });

export default {
  fetch: (request, env) => {
    const url = new URL(request.url);

    // One address for each page.
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice('www.'.length);

      return Response.redirect(url.href, 301);
    }

    if (url.pathname.endsWith('.mp4')) return video(request, env.ASSETS);

    const found = render(url.pathname, env);

    return found ? html(found) : new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Settings & { ASSETS: Fetcher }>;
