import type {
  Access,
  AccessRequest,
  AccessRequestStatus,
  Account,
  AskForAccess,
  PendingUser,
  Registration,
} from '@romp/shared';
import type { output } from 'zod';
import { queueForAdministrators } from '../push';
import { emailProblem, emailSender } from './email';
import { eventYear } from './event-year';
import { registrationsOf } from './registrations';
import { passkeysOf } from './passkeys';
import { configuredAdministrators, emailsWith } from './roles';
import { connectionsOf, PROVEN_EMAIL, type User } from './sessions';
import { vehicleOf } from './vehicles';

const REQUEST_COLUMNS = 'name, message, status, created_at AS createdAt';

export const requestOf = (db: D1Database, userId: string, year: number) =>
  db
    .prepare(
      `SELECT ${REQUEST_COLUMNS} FROM join_requests WHERE user_id = ? AND year = ?`,
    )
    .bind(userId, year)
    .first<AccessRequest>();

/** Anyone with a role, a registration or an approval. Everyone else is waiting. */
const decide = (
  user: User,
  registrations: Registration[],
  request: AccessRequest | null,
): Access => ({
  allowed:
    user.roles.length > 0 ||
    registrations.length > 0 ||
    request?.status === 'approved',
});

export const accountOf = async (
  db: D1Database,
  user: User,
): Promise<Account> => {
  const year = eventYear();
  const [{ results: registrations }, request, connections, passkeys, vehicle] =
    await Promise.all([
      registrationsOf(db, user, year),
      requestOf(db, user.id, year),
      connectionsOf(db, user.id),
      passkeysOf(db, user.id),
      vehicleOf(db, user.id),
    ]);

  return {
    email: user.email,
    connections,
    // A passkey would outlive the reviewers' code, so the app is told not to offer one.
    ...(user.reviewer ? {} : { passkeys }),
    administrator: user.administrator,
    roles: user.roles,
    permissions: user.permissions,
    year,
    registrations,
    vehicle,
    request,
    access: decide(user, registrations, request),
  };
};

/**
 * Whether someone can see or enter groups, and read news. Groups never ask again: once
 * inside, a membership token is enough, so nothing can split up a group.
 */
export const mayAttend = async (db: D1Database, user: User) =>
  (await accountOf(db, user)).access.allowed;

/** Says whether the request is new, or null if it was already answered. */
export const askForAccess = async (
  db: D1Database,
  userId: string,
  { name, message }: output<typeof AskForAccess>,
): Promise<{ isNew: boolean } | null> => {
  const year = eventYear();
  const before = await requestOf(db, userId, year);
  const saved = await db
    .prepare(
      `INSERT INTO join_requests (user_id, year, name, message, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, year) DO UPDATE SET name = excluded.name, message = excluded.message
       WHERE status = 'pending'
       RETURNING user_id`,
    )
    .bind(userId, year, name, message, Date.now())
    .first();

  return saved && { isNew: !before };
};

/**
 * Everyone who is waiting for approval, whether or not they have said who they are, and
 * everyone who was answered. People let in by a role or a registration are not listed.
 */
export const accessRequests = async (env: Env) => {
  const { results } = await env.DB.prepare(
    `SELECT "user"."id" AS userId, ${PROVEN_EMAIL}, COALESCE(asked.name, '') AS name,
       COALESCE(asked.message, '') AS message, COALESCE(asked.status, 'pending') AS status,
       COALESCE(asked.created_at, CAST(unixepoch("user"."createdAt", 'subsec') * 1000 AS INTEGER)) AS createdAt
     FROM "user"
     LEFT JOIN join_requests AS asked ON asked.user_id = "user"."id" AND asked.year = ?1
     WHERE asked.status IN ('approved', 'declined') OR (
       NOT EXISTS (SELECT 1 FROM role_members WHERE role_members.email = lower("user"."email") AND "user"."emailVerified")
       AND lower("user"."email") NOT IN (SELECT value FROM json_each(?2))
       AND NOT EXISTS (SELECT 1 FROM registrations WHERE year = ?1 AND registrations.email = lower("user"."email") AND "user"."emailVerified")
       AND NOT EXISTS (SELECT 1 FROM registration_links JOIN registrations ON registrations.id = registration_id
         WHERE registration_links.user_id = "user"."id" AND year = ?1)
     )
     ORDER BY status = 'pending' DESC, createdAt`,
  )
    .bind(eventYear(), JSON.stringify(configuredAdministrators(env)))
    .all<PendingUser>();

  return results;
};

/** False if there is no such person. They need not have asked. */
export const answerRequest = async (
  db: D1Database,
  userId: string,
  status: Exclude<AccessRequestStatus, 'pending'>,
) => {
  const year = eventYear();
  const answer = db
    .prepare(
      `INSERT INTO join_requests (user_id, year, name, message, status, created_at)
       SELECT "id", ?2, '', '', ?3, ?4 FROM "user" WHERE "id" = ?1
       ON CONFLICT (user_id, year) DO UPDATE SET status = excluded.status`,
    )
    .bind(userId, year, status, Date.now());
  // Declining someone approved earlier must also undo a link made then.
  const unlink = db
    .prepare(
      `DELETE FROM registration_links WHERE user_id = ? AND ? = 'declined'
         AND registration_id IN (SELECT id FROM registrations WHERE year = ?)`,
    )
    .bind(userId, status, year);
  const [answered] = await db.batch([answer, unlink]);

  return (answered?.meta.changes ?? 0) > 0;
};

const NOTICE = {
  title: 'Someone asked to join',
  body: 'Open the app to answer.',
};

/** By push, or by email if no administrator has a phone set up. Leaves out who asked. */
export const notifyAdministrators = async (env: Env) => {
  if ((await queueForAdministrators(env, NOTICE)) > 0) return;

  const send = emailSender(env);

  if (!send) {
    console.warn('Nobody was told about a request to join');

    return;
  }

  const sent = await Promise.allSettled(
    (await emailsWith(env, 'people')).map((email) =>
      send({ to: email, subject: NOTICE.title, text: NOTICE.body }),
    ),
  );
  const problems = sent.flatMap((result) =>
    result.status === 'rejected' ? [emailProblem(result.reason)] : [],
  );
  if (problems.length > 0)
    console.error('Administrators were not emailed', problems);
};
