import { createStartHandler } from '@tanstack/react-start/server';
import { properAddress } from './address.ts';
import { video } from './media.ts';
import { renderPage } from './render.tsx';

const servePage = createStartHandler(renderPage);

export default {
  fetch: (request, env) => {
    const elsewhere = properAddress(request.url);
    if (elsewhere) return Response.redirect(elsewhere, 301);

    return new URL(request.url).pathname.endsWith('.mp4')
      ? video(request, env.ASSETS)
      : servePage(request);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
