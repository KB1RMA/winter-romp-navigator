import { isAllowedText, LANGUAGE_REFUSAL, type Permission } from '@romp/shared';
import type { Context } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { mayAttend } from './accounts/access';
import { hasSecret } from './accounts/auth';
import { bearer, caller, fail, wrongGuess } from './accounts/http';
import { authenticate, type User } from './accounts/sessions';
import { hashToken, secretsMatch } from './security';

type App = { Bindings: Env };

/** Checks a shared secret; only wrong guesses use up the caller's allowance. */
const requireSecret = async (
  c: Pick<Context<App>, 'env' | 'req'>,
  given: string,
  expected: string,
  message: string,
) => {
  if (!(await secretsMatch(given, expected)))
    throw await wrongGuess(c, message);
};

type AttendeeApp = App & { Variables: { user: User; session: string } };

/** Never a 401: the app takes that to mean the event code changed, and forgets it. */
const requireSession = async (c: Pick<Context<App>, 'env' | 'req'>) => {
  const found = await authenticate(c.env, c.req.header('X-Session') ?? '');
  if (!found) throw fail(403, 'Sign in to use this', 'sign-in');

  return found;
};

/**
 * For taking back what someone shared, which must not depend on the event code or on still being
 * registered: they may be deleting their account.
 */
export const anySession = defineMiddleware<App>(async (c, next) => {
  await requireSession(c);
  await next();
});

/** Attendees sign in, and prove they belong to the event with a code the organizers hand out. */
export const attendee = defineMiddleware<AttendeeApp>(async (c, next) => {
  await requireSecret(
    c,
    c.req.header('X-Event-Code') ?? '',
    c.env.EVENT_CODE,
    'Wrong event code',
  );
  const found = await requireSession(c);
  if (!(await mayAttend(c.env.DB, found.user)))
    throw fail(403, 'Sign in as a registered attendee to use this');
  c.set('user', found.user);
  c.set('session', found.session);
  await next();
});

/** The shared key, or the session of someone whose role permits this. */
export const organizer = (permission: Permission) =>
  defineMiddleware<App>(async (c, next) => {
    // The key first, so that it works even while signing in is not set up.
    if (!(await secretsMatch(bearer(c), c.env.ADMIN_TOKEN))) {
      const session = hasSecret(c.env)
        ? await authenticate(c.env, bearer(c))
        : null;
      // The same answer for anyone else, which the app takes to mean the key is wrong.
      if (!session?.user.permissions.includes(permission))
        throw await wrongGuess(c, 'Wrong organizer key');
    }

    await next();
  });

/**
 * Each app makes up a random key and sends it with everything it reports or writes about
 * others. Only its hash is kept, and nobody else ever sees that either.
 */
export const reporterHash = async (c: Pick<Context, 'req'>) => {
  const key = c.req.header('X-Reporter') ?? '';

  return /^[0-9a-f]{64}$/.test(key) ? hashToken(key) : null;
};

export const reporter = defineMiddleware<{
  Bindings: Env;
  Variables: { author: string };
}>(async (c, next) => {
  const author = await reporterHash(c);
  if (!author) throw fail(400, 'Invalid request');
  // A device can make up another key, so its network is limited as well.
  const { success } = await c.env.GUESS_LIMIT.limit({
    key: `report:${caller(c)}`,
  });
  if (!success) throw fail(429, 'Too many reports, wait a minute');
  c.set('author', author);
  await next();
});

/** For words other people will see. */
export const requireAllowedText = (...texts: (string | undefined)[]) => {
  if (!texts.every((text) => isAllowedText(text ?? '')))
    throw fail(400, LANGUAGE_REFUSAL);
};
