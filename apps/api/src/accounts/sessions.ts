import { type Connection, isRelay, type Permission } from '@romp/shared';
import { createAuth } from './auth';
import { isReviewAddress } from './codes';
import { emailSender } from './email';
import { type ConnectedAccount, revokeLater } from './providers';
import { ADMIN, permissionsOf, rolesOf } from './roles';

export type User = {
  id: string;
  /** First and last, from Apple or Google. Empty if neither gave one. */
  name: string;
  /** Null unless proven to be theirs. */
  email: string | null;
  administrator: boolean;
  roles: string[];
  permissions: Permission[];
  /** The stores' reviewers, who sign in with a code that is written down in our review notes. */
  reviewer: boolean;
};

/** Reading a session from a token does not depend on where the server was reached. */
const ANY_ORIGIN = 'https://sessions.invalid';

/** Never let a placeholder address out: see `identity` in ./providers.ts. */
export const PROVEN_EMAIL =
  'CASE WHEN "user"."emailVerified" = 1 THEN "user"."email" END AS email';

/**
 * Whoever a request's headers belong to, whether the session is in a cookie or a token. A
 * cookie's name depends on whether the origin is on HTTPS.
 */
export const sessionOf = async (
  env: Env,
  headers: Headers,
  origin = ANY_ORIGIN,
): Promise<{ user: User; session: string; renewed: Headers } | null> => {
  const { response: found, headers: renewed } = await createAuth(env, origin, {
    withProviders: false,
  }).api.getSession({ headers, returnHeaders: true });
  if (!found) return null;
  const { id, name, email: address, emailVerified } = found.user;
  const email = emailVerified ? address : null;

  const roles = email === null ? [] : await rolesOf(env, email);

  return {
    user: {
      id,
      name,
      email,
      administrator: roles.includes(ADMIN),
      roles,
      permissions: await permissionsOf(env.DB, roles),
      reviewer: email !== null && isReviewAddress(env, email),
    },
    session: found.session.id,
    // For browsers: a cookie that lasts as long as the session, which each use makes longer.
    renewed,
  };
};

export const authenticate = (env: Env, token: string) =>
  token
    ? sessionOf(env, new Headers({ authorization: `Bearer ${token}` }))
    : Promise.resolve(null);

/** Signs out one device. */
export const endSession = (db: D1Database, sessionId: string) =>
  db.prepare('DELETE FROM "session" WHERE "id" = ?').bind(sessionId).run();

export const connectionsOf = async (db: D1Database, userId: string) => {
  const { results } = await db
    .prepare(
      `SELECT "id", "providerId" AS provider FROM "account" WHERE "userId" = ? ORDER BY "createdAt"`,
    )
    .bind(userId)
    .all<Connection>();

  return results;
};

/**
 * Disconnects a provider, unless that could leave no way in. A relay address does not count as
 * one: it gets our codes only while Apple knows our sending domain. All in one statement, so two
 * at the same moment cannot remove the last two.
 */
export const disconnect = async (
  env: Env,
  { id, email }: User,
  connectionId: string,
) => {
  const getsCodes =
    email !== null && !isRelay(email) && emailSender(env) !== null;
  const removed = await env.DB.prepare(
    `DELETE FROM "account" WHERE "id" = ?1 AND "userId" = ?2
       AND (?3 OR (SELECT COUNT(*) FROM "account" WHERE "userId" = ?2) > 1)
     RETURNING "providerId", "accountId", "refreshToken"`,
  )
    .bind(connectionId, id, getsCodes ? 1 : 0)
    .first<ConnectedAccount>();
  if (removed) revokeLater(env, removed);

  return removed !== null;
};

/**
 * Sessions, links, requests and connections go with the user, and the library tells the
 * providers. The organizer's registrations stay.
 */
export const deleteUser = async (env: Env, { id, email }: User) => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM role_members WHERE email = ?').bind(email),
    // What the previous version reads.
    env.DB.prepare('DELETE FROM administrators WHERE email = ?').bind(email),
    env.DB.prepare(
      'DELETE FROM devices WHERE session_id IN (SELECT "id" FROM "session" WHERE "userId" = ?)',
    ).bind(id),
    // Codes not used yet, which are kept next to the address they went to. Not LIKE: D1 takes
    // patterns of 50 bytes at most, and this is longer.
    env.DB.prepare(
      `DELETE FROM "verification"
       WHERE "identifier" = ?1 OR substr("identifier", 1, length(?2)) = ?2`,
    ).bind(`sign-in-otp-${email ?? ''}`, `change-email-otp-${id}:`),
  ]);
  const { internalAdapter } = await createAuth(env, ANY_ORIGIN, {
    withProviders: false,
  }).$context;
  await internalAdapter.deleteUser(id);
};
