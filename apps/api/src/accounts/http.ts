import type { Permission } from '@romp/shared';
import { type Context } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { secretsMatch } from '../security';
import { hasSecret } from './auth';
import { fail } from './fail';
import { authenticate, type User } from './sessions';

export { fail } from './fail';

export type AccountsApp = {
  Bindings: Env;
  Variables: { user: User; session: string };
};

export const parseBody = async <T>(
  c: Context,
  schema: {
    safeParse: (
      value: unknown,
    ) => { success: true; data: T } | { success: false };
  },
): Promise<T> => {
  const result = schema.safeParse(await c.req.json().catch(() => null));
  if (!result.success) throw fail(400, 'Invalid request');

  return result.data;
};

export const bearer = (c: Context) =>
  c.req.header('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';

export const caller = (c: Pick<Context, 'req'>) =>
  c.req.header('CF-Connecting-IP') ?? 'local';

/** For a wrong guess: a 401, or a 429 for someone who keeps guessing. */
export const wrongGuess = async (
  c: Pick<Context<{ Bindings: Env }>, 'env' | 'req'>,
  message: string,
) => {
  const { success } = await c.env.GUESS_LIMIT.limit({ key: caller(c) });

  return success
    ? fail(401, message)
    : fail(429, 'Too many attempts, wait a minute');
};

export const signInLimit = defineMiddleware<AccountsApp>(async (c, next) => {
  const { success } = await c.env.SIGN_IN_LIMIT.limit({ key: caller(c) });
  if (!success) throw fail(429, 'Too many attempts, wait a minute');
  await next();
});

/** For everything else under /auth, some of which writes to the database. */
export const authLimit = defineMiddleware<AccountsApp>(async (c, next) => {
  const { success } = await c.env.GUESS_LIMIT.limit({
    key: `auth:${caller(c)}`,
  });
  if (!success) throw fail(429, 'Too many attempts, wait a minute');
  await next();
});

/** The signed-in user, or null for everyone else, including while nobody can sign in. */
export const currentUser = async (c: Context<AccountsApp>) =>
  hasSecret(c.env)
    ? ((await authenticate(c.env, bearer(c)))?.user ?? null)
    : null;

export const signedIn = defineMiddleware<AccountsApp>(async (c, next) => {
  const found = await authenticate(c.env, bearer(c));
  if (!found) throw await wrongGuess(c, 'Sign in first');
  c.set('user', found.user);
  c.set('session', found.session);
  await next();
});

/** Use after `signedIn`. */
export const permitted = (permission: Permission) =>
  defineMiddleware<AccountsApp>(async (c, next) => {
    if (!c.var.user.permissions.includes(permission))
      throw fail(403, 'Your account may not do this');
    await next();
  });

export const organizerKey = defineMiddleware<AccountsApp>(async (c, next) => {
  if (!(await secretsMatch(bearer(c), c.env.ADMIN_TOKEN)))
    throw await wrongGuess(c, 'Wrong organizer key');
  await next();
});
