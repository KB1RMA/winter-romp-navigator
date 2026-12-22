import type {
  Access,
  AccessMode,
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
import { authenticate, EMAILS, parseEmails, type User } from './sessions';

const REQUEST_COLUMNS = 'name, message, status, created_at AS createdAt';

export const accessMode = async (db: D1Database): Promise<AccessMode> =>
  (await db
    .prepare("SELECT value FROM settings WHERE key = 'access'")
    .first<AccessMode>('value')) ?? 'open';

export const setAccessMode = (db: D1Database, mode: AccessMode) =>
  db
    .prepare(
      `INSERT INTO settings (key, value) VALUES ('access', ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    )
    .bind(mode)
    .run();

export const requestOf = (db: D1Database, userId: string, year: number) =>
  db
    .prepare(
      `SELECT ${REQUEST_COLUMNS} FROM access_requests WHERE user_id = ? AND year = ?`,
    )
    .bind(userId, year)
    .first<AccessRequest>();

const decide = (
  mode: AccessMode,
  user: User,
  registrations: Registration[],
  request: AccessRequest | null,
): Access => ({
  mode,
  allowed:
    mode === 'open' ||
    user.administrator ||
    registrations.length > 0 ||
    request?.status === 'approved',
});

export const accountOf = async (
  db: D1Database,
  user: User,
): Promise<Account> => {
  const year = eventYear();
  const [mode, { results: registrations }, request] = await Promise.all([
    accessMode(db),
    registrationsOf(db, user, year),
    requestOf(db, user.id, year),
  ]);

  return {
    emails: user.emails,
    administrator: user.administrator,
    year,
    registrations,
    request,
    access: decide(mode, user, registrations, request),
  };
};

/**
 * Whether someone can see or enter groups, and read news. Groups never ask again: once
 * inside, a membership token is enough, so a change of setting cannot split up a group.
 */
export const mayAttend = async (db: D1Database, token: string) => {
  if ((await accessMode(db)) === 'open') return true;
  const session = await authenticate(db, token);

  return session !== null && (await accountOf(db, session.user)).access.allowed;
};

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
      `INSERT INTO access_requests (user_id, year, name, message, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, year) DO UPDATE SET name = excluded.name, message = excluded.message
       WHERE status = 'pending'
       RETURNING user_id`,
    )
    .bind(userId, year, name, message, Date.now())
    .first();

  return saved && { isNew: !before };
};

export const accessRequests = async (db: D1Database) => {
  const { results } = await db
    .prepare(
      `SELECT user_id AS userId, ${EMAILS}, name, message, status, access_requests.created_at AS createdAt
       FROM access_requests JOIN users ON users.id = access_requests.user_id
       WHERE year = ? ORDER BY status = 'pending' DESC, access_requests.created_at`,
    )
    .bind(eventYear())
    .all<Omit<PendingUser, 'emails'> & { emails: string }>();

  return results.map(parseEmails);
};

/** False if they never asked. */
export const answerRequest = async (
  db: D1Database,
  userId: string,
  status: Exclude<AccessRequestStatus, 'pending'>,
) => {
  const year = eventYear();
  const answer = db
    .prepare(
      'UPDATE access_requests SET status = ? WHERE user_id = ? AND year = ?',
    )
    .bind(status, userId, year);
  // Declining someone approved earlier must also undo a link made then.
  const unlink = db
    .prepare(
      `DELETE FROM links WHERE user_id = ? AND ? = 'declined'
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

  const { results } = await env.DB.prepare(
    'SELECT email FROM administrators',
  ).all<{ email: string }>();
  const sent = await Promise.allSettled(
    results.map(({ email }) =>
      send({ to: email, subject: NOTICE.title, text: NOTICE.body }),
    ),
  );
  const problems = sent.flatMap((result) =>
    result.status === 'rejected' ? [emailProblem(result.reason)] : [],
  );
  if (problems.length > 0)
    console.error('Administrators were not emailed', problems);
};
