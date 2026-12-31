import { createStartHandler } from '@tanstack/react-start/server';
import { properAddress } from './address.ts';
import { video } from './media.ts';
import { renderPage } from './render.tsx';

const handler = createStartHandler(renderPage);

/**
 * The framework refuses anyone who does not ask for HTML, such as a link checker. There is only
 * HTML to give, so it is told that they did.
 */
const servePage = (request: Request) => {
  const headers = new Headers(request.headers);
  headers.set('Accept', 'text/html');

  return handler(new Request(request, { headers }));
};

export default {
  fetch: (request, env) => {
    const elsewhere = properAddress(request.url);
    if (elsewhere) return Response.redirect(elsewhere, 301);

    return new URL(request.url).pathname.endsWith('.mp4')
      ? video(request, env.ASSETS)
      : servePage(request);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
