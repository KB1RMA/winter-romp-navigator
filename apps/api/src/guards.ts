import type { Context } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { mayAttend } from './accounts/access';
import { bearer, fail, wrongGuess } from './accounts/http';
import { authenticate } from './accounts/sessions';
import { secretsMatch } from './security';

type App = { Bindings: Env };

/** Checks a shared secret; only wrong guesses use up the caller's allowance. */
const requireSecret = async (
  c: Context<App>,
  given: string,
  expected: string,
  message: string,
) => {
  if (!(await secretsMatch(given, expected)))
    throw await wrongGuess(c, message);
};

/** Attendees prove they belong to the event with a code the organizers hand out. */
export const attendee = defineMiddleware<App>(async (c, next) => {
  await requireSecret(
    c,
    c.req.header('X-Event-Code') ?? '',
    c.env.EVENT_CODE,
    'Wrong event code',
  );
  // Not a 401: installed versions take that to mean the event code changed, and forget it.
  if (!(await mayAttend(c.env.DB, c.req.header('X-Session') ?? '')))
    throw fail(403, 'Sign in as a registered attendee to use this');
  await next();
});

/** An administrator's session, or the shared key. */
export const organizer = defineMiddleware<App>(async (c, next) => {
  const session = await authenticate(c.env.DB, bearer(c));
  if (!session?.user.administrator)
    await requireSecret(c, bearer(c), c.env.ADMIN_TOKEN, 'Wrong organizer key');
  await next();
});
