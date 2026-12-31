import { StartServer } from '@tanstack/react-start/server';
import type { AnyRouter } from '@tanstack/react-router';
import {
  defineHandlerCallback,
  getSsrStatus,
} from '@tanstack/react-router/ssr/server';
import { renderToStaticMarkup } from 'react-dom/server';

type Ssr = NonNullable<AnyRouter['ssr']>;

/** The styles each route needs, without the scripts that would make it interactive. */
const withoutScripts = (manifest: Ssr['manifest']): Ssr['manifest'] =>
  manifest && {
    ...manifest,
    routes: Object.fromEntries(
      Object.entries(manifest.routes).map(([id, route]) => [
        id,
        route.css ? { css: route.css } : {},
      ]),
    ),
  };

/**
 * Renders a page as plain HTML that loads no JavaScript, since none of it is interactive. If a
 * page ever needs scripts, use the framework's `defaultStreamHandler` in server.ts instead, and
 * add <Scripts /> to routes/__root.tsx.
 */
export const renderPage = defineHandlerCallback(
  ({ router, responseHeaders }) => {
    try {
      router.ssr = { manifest: withoutScripts(router.ssr?.manifest) };
      const html = renderToStaticMarkup(<StartServer router={router} />);

      return new Response(`<!doctype html>${html}`, {
        status: getSsrStatus(router),
        headers: responseHeaders,
      });
    } finally {
      router.serverSsr?.cleanup();
    }
  },
);
