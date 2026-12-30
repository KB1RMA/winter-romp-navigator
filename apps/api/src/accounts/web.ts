import { EmailAddress, PROVIDER_NAMES, Provider } from '@romp/shared';
import { type Context, Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { escape, list, page } from '../../../../packages/shared/src/page.ts';
import { accountOf } from './access';
import { CODE_MINUTES, createAuth, PROBLEM_PATH } from './auth';
import { CONNECT_PATH, openProvider, startedInApp } from './browser';
import { sendSignInCode } from './codes';
import { type AccountsApp, authLimit, signInLimit } from './http';
import { passkeysOf } from './passkeys';
import { connectionsOf, deleteUser, PROVEN_EMAIL, sessionOf } from './sessions';
import { signInOptions } from './sign-in';

type Page = Context<AccountsApp>;

const HOME = '/account';
/** Sent by the map's website when it shows these pages: see apps/web/worker/members.ts. */
const MAP_HEADER = 'X-Romp-Map';
const TITLE = 'Your account';

const originOf = (c: Page) => new URL(c.req.url).origin;

/** Browsers send their session in a cookie, which scripts cannot read. */
const cookies = (c: Page) =>
  new Headers({ cookie: c.req.header('Cookie') ?? '' });

const visitor = (c: Page) => sessionOf(c.env, cookies(c), originOf(c));

const field = async (c: Page, name: string) => {
  const value = (await c.req.parseBody())[name];

  return typeof value === 'string' ? value.trim() : '';
};

const alert = (message?: string) =>
  message ? `<p role="alert">${escape(message)}</p>` : '';

const button = (action: string, label: string, style = '', inside = '') =>
  `<form method="post" action="${HOME}/${action}">${inside}<button${style && ` class="${style}"`}>${label}</button></form>`;

const hidden = (name: string, value: string) =>
  `<input type="hidden" name="${name}" value="${escape(value)}">`;

const signInPage = (env: Env, problem?: string) => {
  const { email, providers } = signInOptions(env);
  // Links, not forms: browsers hold a form's redirects to `form-action`, so it could not go
  // straight on to the provider.
  const byProvider = providers
    .map(
      (provider) =>
        `<p><a class="button ${provider}" href="${HOME}/provider/${provider}">Continue with ${PROVIDER_NAMES[provider]}</a></p>`,
    )
    .join('');
  const byEmail = email
    ? button(
        'code',
        'Email me a code',
        '',
        '<label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" required>',
      )
    : '';

  return page(
    TITLE,
    `${alert(problem)}<p>Sign in to see or delete your No Whining account. The same account works in the app.</p>
${byProvider}${byEmail || (byProvider ? '' : '<p>Signing in is not set up yet.</p>')}`,
  );
};

const codePage = (email: string, problem?: string) =>
  page(
    'Enter your code',
    `${alert(problem)}<p>We sent a code to ${escape(email)}. It works for ${CODE_MINUTES} minutes.</p>
${button(
  'verify',
  'Sign in',
  '',
  `${hidden('email', email)}<label for="code">Code</label><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>`,
)}
<p><a href="${HOME}">Use a different address</a></p>`,
  );

const accountPage = async (c: Page, problem?: string) => {
  const found = await visitor(c);
  if (!found) return signInPage(c.env, problem);
  withCookies(c, { headers: found.renewed });
  const { email, connections, access, request } = await accountOf(
    c.env.DB,
    found.user,
  );
  const waiting =
    request?.status === 'declined'
      ? '<p>The organizers declined your request. Contact them if you think this is a mistake.</p>'
      : `<p>Your account is waiting for the organizers’ approval.${request ? ' We email you when you are approved.' : ' Open the app and tell them who you are: they answer only once you have.'}</p>`;
  const passkeys = await passkeysOf(c.env.DB, found.user.id);

  return page(
    TITLE,
    `${alert(problem)}${list([
      email ? `Email: ${escape(email)}` : 'No email address',
      ...connections.map(
        ({ provider }) => `Connected to ${PROVIDER_NAMES[provider]}`,
      ),
      ...(passkeys.length > 0 ? [`Passkeys: ${String(passkeys.length)}`] : []),
    ])}
${access.allowed ? '' : waiting}
${access.allowed && c.req.header(MAP_HEADER) ? '<p><a href="/">Open the map</a></p>' : ''}
<p>To change your address or what you are connected to, use the app: Account, on the News tab.</p>
${button('sign-out', 'Sign out', 'quiet')}
<h2>Delete your account</h2>
<p>This deletes your address, your connections, your passkeys, your requests to join and all of your sessions right away. Phones signed in to it get no more notifications. It cannot be undone.</p>
<p>Your group and your trail reports are kept apart from your account. To remove them, leave the group and delete the reports first, where you made them (the app or the website), or let them expire: see <a href="/privacy">Privacy</a>. What you gave the organizers to register for the event is theirs, and stays.</p>
${button(
  'delete',
  'Delete my account',
  'danger',
  '<label class="check"><input type="checkbox" required> I want to delete my account for good</label>',
)}`,
  );
};

/**
 * For a form that leads to a provider. Not a redirect: browsers would hold the provider's own
 * redirects to `form-action`.
 */
const leavePage = (provider: Provider, url: string) =>
  page(
    `Continue to ${PROVIDER_NAMES[provider]}`,
    `<meta http-equiv="refresh" content="0;url=${escape(url)}"><p><a href="${escape(url)}">Continue to ${PROVIDER_NAMES[provider]}</a></p>`,
  );

/** Never repeats what the address says, which anyone could have made up. */
const PROBLEMS: Record<string, string> = {
  access_denied: 'You canceled signing in.',
  user_cancelled_authorize: 'You canceled signing in.',
  account_already_linked_to_different_user:
    'That sign-in already belongs to another No Whining account.',
  state_mismatch: 'That took too long, or was started somewhere else.',
};

/** Hono keeps every cookie apart, which copying a header does not. */
const withCookies = (c: Page, { headers }: Pick<Response, 'headers'>) => {
  headers.getSetCookie().forEach((cookie) => {
    c.header('Set-Cookie', cookie, { append: true });
  });
};

/**
 * An account without the app: Google Play wants deletion on the web, and Facebook wants
 * somewhere to send people. No scripts, so it works anywhere.
 */
export const accountPages = new Hono<AccountsApp>().basePath(HOME);

accountPages.use(
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      styleSrc: ["'unsafe-inline'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
    },
    referrerPolicy: 'same-origin',
  }),
  csrf(),
  async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  },
);

accountPages.onError((error, c) => {
  if (!(error instanceof HTTPException)) throw error;

  return c.html(signInPage(c.env, error.message), error.status);
});

accountPages.get('/', async (c) => c.html(await accountPage(c)));

accountPages.get(PROBLEM_PATH.replace(HOME, ''), (c) => {
  const reason =
    PROBLEMS[c.req.query('error') ?? ''] ?? 'Something went wrong.';

  return c.html(
    page(
      'You are not signed in',
      `<p>${reason}</p>
<p>In the app, close this page and try again.</p>
<p>On the web, <a href="${HOME}">go back to your account</a>.</p>`,
    ),
  );
});

accountPages.post('/code', signInLimit, async (c) => {
  const email = EmailAddress.safeParse(await field(c, 'email'));
  if (!email.success)
    return c.html(signInPage(c.env, 'That is not an email address.'), 400);
  await sendSignInCode(c.env, originOf(c), email.data);

  return c.html(codePage(email.data));
});

accountPages.post('/verify', authLimit, async (c) => {
  const email = EmailAddress.safeParse(await field(c, 'email'));
  if (!email.success) return c.redirect(HOME, 303);
  const response = await createAuth(c.env, originOf(c), {
    withProviders: false,
  }).api.signInEmailOTP({
    body: { email: email.data, otp: await field(c, 'code') },
    headers: cookies(c),
    asResponse: true,
  });
  if (!response.ok)
    return c.html(codePage(email.data, 'That code is wrong or too old.'), 400);
  withCookies(c, response);

  return c.redirect(HOME, 303);
});

accountPages.get('/provider/:provider', authLimit, async (c) => {
  const provider = Provider.safeParse(c.req.param('provider'));
  // Another website's link only gets as far as the list of buttons.
  if (
    c.req.header('Sec-Fetch-Site') === 'cross-site' ||
    !provider.success ||
    !signInOptions(c.env).providers.includes(provider.data)
  )
    return c.redirect(HOME, 303);
  const response = await createAuth(c.env, originOf(c)).api.signInSocial({
    body: {
      provider: provider.data,
      callbackURL: HOME,
      errorCallbackURL: PROBLEM_PATH,
    },
    headers: cookies(c),
    asResponse: true,
  });
  const { url } = await response.json<{ url?: string }>();
  if (!response.ok || !url)
    return c.html(signInPage(c.env, 'Something went wrong.'), 503);
  withCookies(c, response);

  return c.redirect(url, 303);
});

const expired = (c: Page) =>
  c.redirect(`${PROBLEM_PATH}?error=state_mismatch`, 303);

/**
 * The app's browser comes here before it connects a provider. Someone could send their own link
 * to another person, whose sign-in would then open the sender's account, so it names the account.
 */
accountPages.get(CONNECT_PATH.replace(HOME, ''), authLimit, async (c) => {
  const to = c.req.query('to') ?? '';
  const started = await startedInApp(c.env, to);
  if (!started?.connectTo) return expired(c);
  const [owner, connections] = await Promise.all([
    c.env.DB.prepare(`SELECT ${PROVEN_EMAIL} FROM "user" WHERE "id" = ?`)
      .bind(started.connectTo)
      .first<{ email: string | null }>(),
    connectionsOf(c.env.DB, started.connectTo),
  ]);
  if (!owner) return expired(c);
  const name = PROVIDER_NAMES[started.provider];

  return c.html(
    page(
      `Connect ${name}`,
      `<p>From now on, your ${name} sign-in will open this No Whining account:</p>
${list([
  owner.email ? escape(owner.email) : 'No email address',
  ...connections.map(
    ({ provider }) => `Connected to ${PROVIDER_NAMES[provider]}`,
  ),
])}
<p><strong>Continue only if this account is yours</strong> and you just chose “Connect ${name}” in the app. If someone sent you this link, close the page.</p>
${button(`connect?${new URLSearchParams({ to }).toString()}`, `Connect ${name}`, started.provider)}`,
    ),
  );
});

accountPages.post(CONNECT_PATH.replace(HOME, ''), authLimit, async (c) => {
  const to = c.req.query('to') ?? '';
  const started = await startedInApp(c.env, to);
  if (!started?.connectTo) return expired(c);
  const response = await openProvider(c.env, originOf(c), to);
  const url = response.headers.get('Location');
  if (!url) return expired(c);
  withCookies(c, response);

  return c.html(leavePage(started.provider, url));
});

accountPages.post('/sign-out', async (c) => {
  const response = await createAuth(c.env, originOf(c), {
    withProviders: false,
  }).api.signOut({ headers: cookies(c), asResponse: true });
  withCookies(c, response);

  return c.redirect(HOME, 303);
});

accountPages.post('/delete', async (c) => {
  const found = await visitor(c);
  if (!found) return c.redirect(HOME, 303);
  await deleteUser(c.env, found.user);

  return c.html(
    page('Your account is deleted', '<p>You can use the map without one.</p>'),
  );
});
