# Public website

`nowhining.me`: the landing page, and the privacy, terms and support pages that the store listings link to. It is `apps/site`, server-rendered React with [TanStack Start](https://tanstack.com/start) on a Cloudflare Worker. The [web map](web.md) uses the same router, React and Vite.

## How it is put together

| Where                   | Holds                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `src/routes/`           | A file per page. `routeTree.gen.ts` is written from them: commit it                |
| `src/routes/__root.tsx` | The document around every page, and the page for a wrong address                   |
| `src/seo.ts`            | Titles, descriptions and link previews, and the pages the sitemap has              |
| `src/settings.ts`       | What the pages need from the Worker's settings                                     |
| `src/server.ts`         | Sends `www` to the plain address, cuts videos into ranges, and serves pages        |
| `src/media/`            | Pictures and videos. The build adds a hash to each name, so browsers can keep them |
| `packages/ui`           | The header, footer and styles shared with the pages the API serves                 |

The API's own pages, such as `/account`, are React too. `apps/api/src/web-page.tsx` renders them with the same components, so a change to the header or footer reaches both. They ask search engines to stay away.

## No scripts

Nothing on these pages needs JavaScript, so they load none: `src/render.tsx` sends plain HTML with its styles inside. That is quick on a weak signal. A test checks it. The build still makes script files, which no page asks for. If a page ever needs scripts, that file says what to change.

## Accessibility

Two checks, both in CI:

- **Lint:** the strict rules of `eslint-plugin-jsx-a11y-x` cover the website, the [web map](web.md#accessibility), `packages/ui` and the API's pages. It is the ESLint community's fork of `eslint-plugin-jsx-a11y`, which does not support ESLint 10.
- **axe, in a browser:** `npm run test:e2e -w apps/site` checks every page in the sitemap and the page for a wrong address. `npm run test:e2e -w apps/api` checks the account pages at each step. `npm run test:e2e -w apps/web` checks the web map. All use `packages/ui/testing/accessibility.ts`, which looks in light and dark, on a phone and a desktop.

axe cannot judge text over a picture. After changing the landing page's photo or its text, look at the contrast yourself. A video with sound needs captions.

## Add a page

1. Add `src/routes/<name>.tsx`, with `head: () => seo({ … })` for its title and description.
2. Add its address to `PAGES` in `src/seo.ts`, which puts it in the sitemap. Add it to `PATHS` in `test/site.test.ts`.

## Run it

```bash
npm run dev -w apps/site      # while editing, on port 5174
npm run preview -w apps/site  # the built site, as Cloudflare runs it
npm test -w apps/site         # builds it, then checks the built Worker
npm run test:e2e -w apps/site # builds it, then checks accessibility in a browser
```

To deploy it, see [deploying.md](deploying.md#website-cloudflare).
