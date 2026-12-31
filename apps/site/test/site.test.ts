/** Runs the built Worker as Cloudflare would. `npm test` builds it first. */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { unstable_startWorker as startWorker } from 'wrangler';

const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const PATHS = ['/', '/privacy', '/terms', '/support'];

let worker: Awaited<ReturnType<typeof startWorker>>;

/** Reads each answer to its end: one left open keeps the Worker from stopping. */
const get = async (path: string, headers: Record<string, string> = {}) => {
  const response = await worker.fetch(`https://nowhining.me${path}`, {
    headers,
    redirect: 'manual',
  });
  const { status, headers: answered } = response;
  const body = await response.arrayBuffer();

  return {
    status,
    headers: answered,
    size: body.byteLength,
    text: new TextDecoder().decode(body),
  };
};

const html = async (path: string) => (await get(path)).text;
const pages = () => Promise.all(PATHS.map(html));
const all = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, found = '']) => found);

before(async () => {
  worker = await startWorker({
    config: join(import.meta.dirname, '../dist/server/wrangler.json'),
    bindings: {
      API_URL: { type: 'plain_text', value: 'https://api.test' },
      MAP_URL: { type: 'plain_text', value: 'https://map.test' },
      SUPPORT_EMAIL: { type: 'plain_text', value: 'help<@example.com' },
      COMMIT: { type: 'plain_text', value: COMMIT },
    },
    dev: { server: { port: 0 }, inspector: false, logLevel: 'error' },
  });
  await worker.ready;
});

after(() => worker.dispose());

test('serves the landing page and the pages the store listings link to', async () => {
  const responses = await Promise.all(PATHS.map((path) => get(path)));
  assert.deepEqual(
    responses.map(({ status }) => status),
    [200, 200, 200, 200],
  );
});

test('gives the page to those who do not ask for HTML', async () => {
  const response = await get('/privacy', { Accept: 'application/json' });
  assert.equal(response.status, 200);
  assert.ok(response.text.includes('<h1>Privacy policy</h1>'));
});

test('answers an address that leads nowhere with a page that says so', async () => {
  const response = await get('/nothing');
  const body = response.text;
  assert.equal(response.status, 404);
  assert.ok(body.includes('<h1>Page not found</h1>'));
  assert.ok(!body.includes('rel="canonical"'));
});

test('gives every page the same header and footer', async () => {
  const [first, ...others] = (await pages()).map((body) =>
    body.match(/<(header|footer)[ >].*?<\/\1>/gs),
  );
  const [top = '', bottom = ''] = first ?? [];
  assert.ok(top.includes('href="/"'));
  assert.ok(top.includes('href="https://map.test"'));
  assert.ok(top.includes('href="https://api.test/account"'));
  assert.ok(bottom.includes('href="/terms"'));
  others.forEach((chrome) => {
    assert.deepEqual(chrome, first);
  });
});

test('says the year, and which build is running', async () => {
  const body = await html('/');
  assert.ok(
    body.includes(`© ${String(new Date().getUTCFullYear())} No Whining`),
  );
  assert.ok(body.includes(`/commit/${COMMIT}">Version `));
  assert.ok(body.includes('(0123456)'));
});

test('shows the support address, escaped', async () => {
  assert.ok((await html('/support')).includes('mailto:help&lt;@example.com'));
});

test('colors the browser in light and in dark', async () => {
  assert.equal(all(await html('/'), /name="(theme-color)"/g).length, 2);
});

test('loads no scripts', async () => {
  (await pages()).forEach((body) => {
    assert.deepEqual(
      all(body, /<script([^>]*)>/gi).filter(
        (attributes) => !attributes.includes('application/ld+json'),
      ),
      [],
    );
    assert.ok(!body.includes('modulepreload'));
  });
});

test('tells search engines about every page', async () => {
  const bodies = await pages();
  const canonical = bodies.flatMap((body) =>
    all(body, /<link rel="canonical" href="([^"]+)"/g),
  );
  assert.deepEqual(
    canonical,
    PATHS.map((path) => `https://nowhining.me${path}`),
  );
  [
    /<title>([^<]+)/g,
    /<meta name="description" content="([^"]+)"/g,
    /<meta property="og:title" content="([^"]+)"/g,
  ].forEach((pattern) => {
    const found = bodies.flatMap((body) => all(body, pattern));
    // One for each page, and none the same.
    assert.equal(found.length, PATHS.length);
    assert.equal(new Set(found).size, PATHS.length);
  });

  const sitemap = await get('/sitemap.xml');
  assert.match(sitemap.headers.get('Content-Type') ?? '', /^application\/xml/);
  assert.deepEqual(all(sitemap.text, /<loc>([^<]+)/g), canonical);
  assert.ok(
    (await html('/robots.txt')).includes('https://nowhining.me/sitemap.xml'),
  );
});

test('describes the app as data', async () => {
  const [data = ''] = all(
    await html('/'),
    /<script type="application\/ld\+json">(.*?)<\/script>/gs,
  );
  const { '@graph': graph } = JSON.parse(data) as {
    '@graph': { '@type': string }[];
  };
  assert.deepEqual(
    graph.map(({ '@type': type }) => type),
    ['WebSite', 'MobileApplication'],
  );
});

test('has every file the pages name, and lets browsers keep it', async () => {
  const names = [
    ...new Set(
      (await pages()).flatMap((body) =>
        all(
          body,
          /(?:(?:src|poster|content)="|url\()["']?(?:https:\/\/nowhining\.me)?(\/[^"')]+\.\w+)/g,
        ),
      ),
    ),
  ];
  assert.ok(names.length >= 10, names.join());
  const responses = await Promise.all(names.map((name) => get(name)));
  responses.forEach(({ status, headers }, index) => {
    const name = names[index] ?? '';
    assert.equal(status, 200, name);
    if (name.startsWith('/assets/'))
      assert.match(headers.get('Cache-Control') ?? '', /immutable/, name);
  });
  assert.equal((await get('/favicon.ico')).status, 200);
});

test('answers a range request for a video', async () => {
  const [file = ''] = all(await html('/'), /<source src="([^"]+)"/g);
  const part = await get(file, { Range: 'bytes=0-9' });
  assert.equal(part.status, 206);
  assert.equal(part.size, 10);
});
