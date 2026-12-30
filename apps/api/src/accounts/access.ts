import type {
  Access,
  AccessRequest,
  AccessRequestStatus,
  Account,
  AskForAccess,
  PendingUser,
  Registration,
  Vehicle,
} from '@romp/shared';
import { describeVehicle, isWaiting } from '@romp/shared';
import { eventYear } from './event-year';
import { registrationsOf } from './registrations';
import { passkeysOf } from './passkeys';
import { notificationSettingsOf } from './preferences';
import { configuredAdministrators } from './roles';
import { connectionsOf, PROVEN_EMAIL, type User } from './sessions';
import { saveVehicle, vehicleOf } from './vehicles';

const REQUEST_COLUMNS =
  'name, message, attending, registered_as AS registeredAs, status, created_at AS createdAt';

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
  const [
    { results: registrations },
    request,
    connections,
    passkeys,
    vehicle,
    notifications,
  ] = await Promise.all([
    registrationsOf(db, user, year),
    requestOf(db, user.id, year),
    connectionsOf(db, user.id),
    passkeysOf(db, user.id),
    vehicleOf(db, user.id),
    notificationSettingsOf(db, user.id),
  ]);

  return {
    email: user.email,
    name: user.name,
    connections,
    // A passkey would outlive the reviewers' code, so the app is told not to offer one.
    ...(user.reviewer ? {} : { passkeys }),
    administrator: user.administrator,
    roles: user.roles,
    permissions: user.permissions,
    year,
    registrations,
    vehicle,
    notifications,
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
  { name, attending, registeredAs, vehicle, message }: AskForAccess,
): Promise<{ isNew: boolean } | null> => {
  const year = eventYear();
  const before = await requestOf(db, userId, year);
  const saved = await db
    .prepare(
      `INSERT INTO join_requests (user_id, year, name, attending, registered_as, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, year) DO UPDATE SET name = excluded.name, attending = excluded.attending,
         registered_as = excluded.registered_as, message = excluded.message
       WHERE status = 'pending'
       RETURNING user_id`,
    )
    .bind(userId, year, name, attending, registeredAs, message, Date.now())
    .first();
  if (!saved) return null;
  if (vehicle) await saveVehicle(db, userId, vehicle);

  return { isNew: !before };
};

type Driven = Pick<Vehicle, 'year' | 'model' | 'color'>;

/**
 * Everyone who is waiting for approval, whether or not they have said who they are, and
 * everyone who was answered. People let in by a role or a registration are not listed.
 */
export const accessRequests = async (env: Env) => {
  const { results } = await env.DB.prepare(
    `SELECT "user"."id" AS userId, ${PROVEN_EMAIL}, COALESCE(asked.name, '') AS name,
       asked.attending, COALESCE(asked.registered_as, '') AS registeredAs,
       vehicles.year, vehicles.model, vehicles.color,
       COALESCE(asked.message, '') AS message, COALESCE(asked.status, 'pending') AS status,
       COALESCE(asked.created_at, CAST(unixepoch("user"."createdAt", 'subsec') * 1000 AS INTEGER)) AS createdAt
     FROM "user"
     LEFT JOIN join_requests AS asked ON asked.user_id = "user"."id" AND asked.year = ?1
     LEFT JOIN vehicles ON vehicles.user_id = "user"."id"
     WHERE asked.status IN ('approved', 'declined') OR (
       NOT EXISTS (SELECT 1 FROM role_members WHERE role_members.email = lower("user"."email") AND "user"."emailVerified")
       AND lower("user"."email") NOT IN (SELECT value FROM json_each(?2))
       AND NOT EXISTS (SELECT 1 FROM registrations WHERE registrations.year = ?1 AND registrations.email = lower("user"."email") AND "user"."emailVerified")
       AND NOT EXISTS (SELECT 1 FROM registration_links JOIN registrations ON registrations.id = registration_id
         WHERE registration_links.user_id = "user"."id" AND registrations.year = ?1)
     )
     ORDER BY status = 'pending' DESC, createdAt`,
  )
    .bind(eventYear(), JSON.stringify(configuredAdministrators(env)))
    .all<
      Omit<PendingUser, 'vehicle'> & (Driven | Record<keyof Driven, null>)
    >();

  return results.map(({ year, model, color, ...person }): PendingUser => ({
    ...person,
    vehicle: year === null ? null : describeVehicle({ year, model, color }),
  }));
};

/** How many people have sent their profile and wait for an answer. */
export const waitingCount = async (env: Env) =>
  (await accessRequests(env)).filter(isWaiting).length;

/** Ids of everyone with an account who is not let in, whether waiting or declined. */
export const shutOut = async (env: Env) =>
  (await accessRequests(env))
    .filter(({ status }) => status !== 'approved')
    .map(({ userId }) => userId);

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
