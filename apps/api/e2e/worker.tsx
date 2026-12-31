// The real API, whole and unchanged, with the outside world replaced: Apple, Google, Facebook
// and the email service are pretend, and nothing leaves this computer. It is a Worker of its
// own, so there is no switch in the real one that could let someone in: see
// docs/accounts.md > Testing.
import { Provider, PROVIDER_NAMES } from '@romp/shared';
import worker from '../src';
import type { ReactNode } from 'react';
import { escape } from '../src/accounts/escape';
import { webPage } from '../src/web-page';
import {
  AUTHORIZE_URLS,
  type Claims,
  codeFor,
  fakeProviders,
} from './providers';

export { EventHub, GroupRoom } from '../src';

/** Where the pretend providers ask people. Another site than the API, as the real ones are. */
const AUTHORIZE = 'http://127.0.0.1:8788/e2e/authorize';
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** People to sign in as. Tests pick one by name. */
const PEOPLE: Record<Provider, Record<string, Claims>> = {
  apple: {
    'Pat, hiding their address': {
      sub: 'apple-pat',
      email: 'abc123@privaterelay.appleid.com',
      email_verified: 'true',
    },
  },
  google: {
    Pat: { sub: 'google-pat', email: 'pat@gmail.com', email_verified: true },
    Admin: {
      sub: 'google-admin',
      email: 'admin@gmail.com',
      email_verified: true,
    },
    'Sam, with an address Google does not vouch for': {
      sub: 'google-sam',
      email: 'sam@example.com',
      email_verified: true,
    },
  },
  facebook: {
    Pat: { sub: '1000001', email: 'pat@gmail.com' },
    'Alex, without an address': { sub: '1000002' },
  },
};

type Email = { to: string; subject: string; text: string };
const outbox: Email[] = [];

const answerProvider = fakeProviders();

const throwawayKey = async () => {
  const { privateKey } = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const bytes = new Uint8Array(
    (await crypto.subtle.exportKey('pkcs8', privateKey)) as ArrayBuffer,
  );

  return `-----BEGIN PRIVATE KEY-----\n${bytes.toBase64()}\n-----END PRIVATE KEY-----`;
};

let appleKey: Promise<string> | null = null;

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);

  if (request.url === 'https://api.resend.com/emails') {
    const { to, subject, text } = await request.json<Email>();
    outbox.push({ to, subject, text });

    return Response.json({ id: crypto.randomUUID() });
  }

  const answer = await answerProvider(request);
  if (!answer) throw new Error(`Nothing may leave this server: ${request.url}`);

  return answer;
};

const html = (title: string, body: ReactNode) =>
  new Response(webPage({ MAP_MEMBERS: 'off', MAP_URL: '' }, title, body), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

const authorizePage = (provider: Provider, authorizeUrl: string) => {
  const asked = new URL(authorizeUrl).searchParams;
  const back = asked.get('redirect_uri') ?? '';
  const state = asked.get('state') ?? '';
  // Apple posts its answer. The others send people back with it in the address.
  const method = provider === 'apple' ? 'post' : 'get';

  const choice = (label: string, answer: Record<string, string>) => (
    <form key={label} method={method} action={back}>
      {Object.entries({ ...answer, state }).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit">{label}</button>
    </form>
  );

  return html(
    `Pretend ${PROVIDER_NAMES[provider]}`,
    <>
      {Object.entries(PEOPLE[provider]).map(([name, claims]) =>
        choice(name, {
          code: codeFor(authorizeUrl, claims),
          // Apple adds this the first time.
          ...(provider === 'apple'
            ? { user: JSON.stringify({ email: claims.email }) }
            : {}),
        }),
      )}
      {choice('Cancel', {
        error:
          provider === 'apple' ? 'user_cancelled_authorize' : 'access_denied',
      })}
    </>,
  );
};

const pretendUrl = (url: string) => {
  const provider = Provider.options.find((candidate) =>
    url.startsWith(`${AUTHORIZE_URLS[candidate]}?`),
  );

  return provider
    ? `${AUTHORIZE}/${provider}?${new URLSearchParams({ url }).toString()}`
    : url;
};

/** Leads browsers to the pretend providers instead of the real ones. */
const redirected = async (response: Response) => {
  const location = response.headers.get('location');

  if (location) {
    const headers = new Headers(response.headers);
    headers.set('location', pretendUrl(location));

    return new Response(response.body, { status: response.status, headers });
  }

  if (!response.headers.get('content-type')?.startsWith('text/html'))
    return response;
  const text = (await response.text()).replace(/https:\/\/[^"]+/g, (url) =>
    escape(pretendUrl(url.replaceAll('&amp;', '&'))),
  );

  return new Response(text, response);
};

const ownPages = (url: URL) => {
  const [, first, second, provider] = url.pathname.split('/');
  if (first !== 'e2e') return null;

  if (second === 'emails')
    return Response.json(
      outbox.filter(({ to }) => to === url.searchParams.get('to')),
    );
  const known = Provider.safeParse(provider);

  return second === 'authorize' && known.success
    ? authorizePage(known.data, url.searchParams.get('url') ?? '')
    : new Response('Not found', { status: 404 });
};

export default {
  fetch: async (request, env, ctx) => {
    const url = new URL(request.url);
    // Only ever for this computer, should anyone manage to deploy it.
    if (!LOCAL_HOSTS.includes(url.hostname))
      return new Response('For tests on one computer only', { status: 403 });
    const own = ownPages(url);
    if (own) return own;
    appleKey ??= throwawayKey();

    return redirected(
      await worker.fetch(request, { ...env, APPLE_KEY: await appleKey }, ctx),
    );
  },
  queue: worker.queue,
} satisfies ExportedHandler<
  Env,
  Parameters<typeof worker.queue>[0]['messages'][number]['body']
>;
