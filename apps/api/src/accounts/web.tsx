import {
  type Account,
  describeVehicle,
  EmailAddress,
  isWaiting,
  PROVIDER_NAMES,
  Provider,
  REGISTERED_AS_LABELS,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { EventLink } from '@romp/ui';
import type { ReactNode } from 'react';
import { SITE_URL } from '../../../../packages/shared/src/site.ts';
import { accessRequests, accountOf } from './access';
import { submitRequest } from './ask';
import { CODE_MINUTES, createAuth, PROBLEM_PATH } from './auth';
import { CONNECT_PATH, openProvider, startedInApp } from './browser';
import { sendSignInCode } from './codes';
import { type AccountsApp, authLimit, signInLimit } from './http';
import { passkeysOf } from './passkeys';
import {
  type ProfileFields,
  profileFields,
  ProfileInputs,
  readProfile,
  savedFields,
} from './profile-form';
import { rememberReturn, safeReturn, takeReturn } from './return-to';
import { letsMembersOnMap, webPage } from '../web-page';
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

const Alert = ({ children }: { children: string | undefined }) =>
  children ? <p role="alert">{children}</p> : null;

type ActionProps = {
  /** Where the form goes, under this page. */
  action: string;
  label: string;
  look?: 'quiet' | 'danger' | Provider;
  children?: ReactNode;
};

/** A button that does something, in a form of its own with whatever it sends. */
const Action = ({ action, label, look, children }: ActionProps) => (
  <form method="post" action={`${HOME}/${action}`}>
    {children}
    <button type="submit" className={look}>
      {label}
    </button>
  </form>
);

const signInPage = (env: Env, problem?: string) => {
  const { email, providers } = signInOptions(env);

  return webPage(
    env,
    'Sign in or create an account',
    <>
      <Alert>{problem}</Alert>
      <p>
        No Whining has the trail map for the Winter Romp. Only registered Winter
        Romp attendees are approved for access, and the organizers check every
        account. Register for the event at <EventLink />.
      </p>
      <ol>
        <li>Make an account, or sign in to the one you have</li>
        <li>Say who you are, so the organizers recognize you</li>
        <li>Get approved: they check you against the registrations</li>
        <li>
          {letsMembersOnMap(env)
            ? 'Open the web map, or download the trail map in the app'
            : 'Download the trail map in the app'}
        </li>
      </ol>
      {/* Links, not forms: browsers hold a form's redirects to `form-action`, so it could not go
          straight on to the provider. */}
      {providers.map((provider) => (
        <p key={provider}>
          <a
            className={`button ${provider}`}
            href={`${HOME}/provider/${provider}`}
          >{`Continue with ${PROVIDER_NAMES[provider]}`}</a>
        </p>
      ))}
      {email ? (
        <Action action="code" label="Email me a code">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </Action>
      ) : null}
      {email || providers.length > 0 ? null : (
        <p>Signing in is not set up yet.</p>
      )}
      <p>
        The same account works in the app and on the web. Sign in to see or
        delete it.
      </p>
    </>,
  );
};

const codePage = (env: Env, email: string, problem?: string) =>
  webPage(
    env,
    'Enter your code',
    <>
      <Alert>{problem}</Alert>
      <p>{`We sent a code to ${email}. It works for ${String(CODE_MINUTES)} minutes.`}</p>
      <Action action="verify" label="Sign in">
        <input type="hidden" name="email" value={email} />
        <label htmlFor="code">Code</label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </Action>
      <p>
        <a href={HOME}>Use a different address</a>
      </p>
    </>,
  );

/** What the organizers said, or the form that asks them. */
const Approval = ({
  account,
  fields,
  problem,
}: {
  account: Account;
  fields?: ProfileFields | undefined;
  problem?: string | undefined;
}) => {
  const { request, email, vehicle } = account;
  const inputs = <ProfileInputs fields={fields ?? savedFields(account)} />;
  if (request?.status === 'declined')
    return (
      <>
        <h2>Not approved</h2>
        <p>
          The organizers declined your request. Contact them if you think this
          is a mistake.
        </p>
      </>
    );
  if (!request)
    return (
      <>
        <h2>Ask for access</h2>
        <p>
          You have an account. Now tell the organizers who you are. They check
          everyone against the event’s registrations. Only registered Winter
          Romp attendees are approved, so if you have not registered, do that
          first at <EventLink />.
        </p>
        <Alert>{problem}</Alert>
        <Action action="request" label="Send for approval">
          {inputs}
        </Action>
        <p className="hint">
          The organizers see this and your email address. Once you are in, your
          group sees your vehicle.
        </p>
      </>
    );
  const { name, attending, registeredAs, message } = request;
  const sent = [
    name,
    attending ? `${REGISTERED_AS_LABELS[attending]} ${registeredAs ?? ''}` : '',
    vehicle ? describeVehicle(vehicle) : '',
    message,
  ].filter(Boolean);

  return (
    <>
      <h2>Waiting for approval</h2>
      <p>
        The organizers have your request. They check it against the event’s
        registrations, and let in the people who are coming.{' '}
        {email
          ? `We email ${email} as soon as you are approved.`
          : 'Your account has no email address, so look here again later.'}
      </p>
      <h2>What you sent</h2>
      <ul>
        {sent.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <details open={Boolean(problem)}>
        <summary>Change it</summary>
        <Alert>{problem}</Alert>
        <Action action="request" label="Send the changes">
          {inputs}
        </Action>
      </details>
    </>
  );
};

/** Where to go once let in. The map's website is only linked for people it lets in. */
const approvedSection = async (c: Page, { permissions = [] }: Account) => {
  const onMap = Boolean(c.req.header(MAP_HEADER));
  const map = onMap ? '' : c.env.MAP_URL;
  const moderates = permissions.length > 0;
  const waiting = permissions.includes('people')
    ? (await accessRequests(c.env)).filter(isWaiting).length
    : 0;

  return (
    <>
      <h2>You’re in</h2>
      <p>
        In the app, download the trail map while you have a signal. There may be
        none on the trails.
      </p>
      {onMap || moderates || letsMembersOnMap(c.env) ? (
        <p>
          <a className="button" href={`${map}/`}>
            Open the map
          </a>
        </p>
      ) : null}
      {moderates ? (
        <p>
          <a
            className="button"
            href={`${map}/admin${waiting > 0 ? '/people' : ''}`}
          >
            {waiting > 0
              ? `Moderation: ${String(waiting)} waiting`
              : 'Moderation'}
          </a>
        </p>
      ) : null}
    </>
  );
};

type Connections = Pick<Account, 'connections'>['connections'];

/** What an account is known by. */
const Identity = ({
  email,
  connections,
  passkeys = 0,
}: {
  email: string | null;
  connections: Connections;
  passkeys?: number;
}) => (
  <ul>
    <li>{email ?? 'No email address'}</li>
    {connections.map(({ provider }) => (
      <li key={provider}>{`Connected to ${PROVIDER_NAMES[provider]}`}</li>
    ))}
    {passkeys > 0 ? <li>{`Passkeys: ${String(passkeys)}`}</li> : null}
  </ul>
);

const accountPage = async (
  c: Page,
  { problem, ...draft }: { problem?: string; fields?: ProfileFields } = {},
) => {
  const found = await visitor(c);
  if (!found) return c.html(signInPage(c.env, problem));
  withCookies(c, { headers: found.renewed });
  const account = await accountOf(c.env.DB, found.user);
  const { email, connections, access } = account;
  const returnTo = access.allowed ? takeReturn(c, originOf(c)) : null;
  if (returnTo && !problem) return c.redirect(returnTo, 303);
  const passkeys = await passkeysOf(c.env.DB, found.user.id);

  return c.html(
    webPage(
      c.env,
      TITLE,
      <>
        {access.allowed ? (
          await approvedSection(c, account)
        ) : (
          <Approval account={account} fields={draft.fields} problem={problem} />
        )}
        <h2>Signed in</h2>
        <Identity
          email={email && `Email: ${email}`}
          connections={connections}
          passkeys={passkeys.length}
        />
        <p>
          To change your address or what you are connected to, use the app: the
          person at the top right of any tab.
        </p>
        <Action action="sign-out" label="Sign out" look="quiet" />
        <h2>Delete your account</h2>
        <p>
          This deletes your address, your connections, your passkeys, your
          requests to join and all of your sessions right away. Phones signed in
          to it get no more notifications. It cannot be undone.
        </p>
        <p>
          Your group and your trail reports are kept apart from your account. To
          remove them, leave the group and delete the reports first, where you
          made them (the app or the website), or let them expire: see{' '}
          <a href="/privacy">Privacy</a>. What you gave the organizers to
          register for the event is theirs, and stays.
        </p>
        <Action action="delete" label="Delete my account" look="danger">
          <label className="check">
            <input type="checkbox" required /> I want to delete my account for
            good
          </label>
        </Action>
      </>,
    ),
    problem ? 400 : 200,
  );
};

/**
 * For a form that leads to a provider. Not a redirect: browsers would hold the provider's own
 * redirects to `form-action`.
 */
const leavePage = (env: Env, provider: Provider, url: string) =>
  webPage(
    env,
    `Continue to ${PROVIDER_NAMES[provider]}`,
    <>
      <meta httpEquiv="refresh" content={`0;url=${url}`} />
      <p>
        <a href={url}>{`Continue to ${PROVIDER_NAMES[provider]}`}</a>
      </p>
    </>,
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
      imgSrc: [SITE_URL],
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

accountPages.get('/', (c) => {
  const to = c.req.query('to') ?? '';
  // Only the map's website has pages to go back to.
  if (!c.req.header(MAP_HEADER) || !safeReturn(to, originOf(c)))
    return accountPage(c);
  rememberReturn(c, to);

  return c.redirect(HOME, 303);
});

accountPages.post('/request', authLimit, async (c) => {
  const found = await visitor(c);
  if (!found) return c.redirect(HOME, 303);
  const fields = profileFields(await c.req.parseBody());
  const read = readProfile(fields);
  if ('problem' in read)
    return accountPage(c, { problem: read.problem, fields });

  try {
    await submitRequest(c, found.user.id, read.profile);
  } catch (error) {
    if (!(error instanceof HTTPException)) throw error;

    return accountPage(c, { problem: error.message, fields });
  }

  return c.redirect(HOME, 303);
});

accountPages.get(PROBLEM_PATH.replace(HOME, ''), (c) => {
  const reason =
    PROBLEMS[c.req.query('error') ?? ''] ?? 'Something went wrong.';

  return c.html(
    webPage(
      c.env,
      'You are not signed in',
      <>
        <p>{reason}</p>
        <p>In the app, close this page and try again.</p>
        <p>
          On the web, <a href={HOME}>go back to your account</a>.
        </p>
      </>,
    ),
  );
});

accountPages.post('/code', signInLimit, async (c) => {
  const email = EmailAddress.safeParse(await field(c, 'email'));
  if (!email.success)
    return c.html(signInPage(c.env, 'That is not an email address.'), 400);
  await sendSignInCode(c.env, originOf(c), email.data);

  return c.html(codePage(c.env, email.data));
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
    return c.html(
      codePage(c.env, email.data, 'That code is wrong or too old.'),
      400,
    );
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
    webPage(
      c.env,
      `Connect ${name}`,
      <>
        <p>{`From now on, your ${name} sign-in will open this No Whining account:`}</p>
        <Identity email={owner.email} connections={connections} />
        <p>
          <strong>Continue only if this account is yours</strong>
          {` and you just chose “Connect ${name}” in the app. If someone sent you this link, close the page.`}
        </p>
        <Action
          action={`connect?${new URLSearchParams({ to }).toString()}`}
          label={`Connect ${name}`}
          look={started.provider}
        />
      </>,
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

  return c.html(leavePage(c.env, started.provider, url));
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
    webPage(
      c.env,
      'Your account is deleted',
      <p>You can use the map without one.</p>,
    ),
  );
});
