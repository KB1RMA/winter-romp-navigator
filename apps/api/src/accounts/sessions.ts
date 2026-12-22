import type { PushDevice } from '@romp/shared';
import { saveDevice } from '../push';
import { hashToken, randomToken } from '../security';

export const DAY_MS = 24 * 60 * 60_000;
export const SESSION_MS = 180 * DAY_MS;

export type User = { id: string; emails: string[]; administrator: boolean };

/** A user's addresses as JSON, for a query with `users` in it. Read it with `parseEmails`. */
export const EMAILS =
  '(SELECT json_group_array(email) FROM (SELECT email FROM emails WHERE user_id = users.id ORDER BY email)) AS emails';
export const parseEmails = <T extends { emails: string }>(row: T) => ({
  ...row,
  emails: JSON.parse(row.emails) as string[],
});

type SessionRow = {
  id: string;
  emails: string;
  administrator: number;
  lastUsedAt: number;
};

/** Creates the user the first time. Only call this once the address is proven to be theirs. */
export const startSession = async (db: D1Database, email: string) => {
  const token = randomToken();
  const id = crypto.randomUUID();
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (id, created_at, last_seen_at)
         SELECT ?1, ?2, ?2 WHERE NOT EXISTS (SELECT 1 FROM emails WHERE email = ?3)`,
      )
      .bind(id, now, email),
    db
      .prepare(
        'INSERT INTO emails (email, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING',
      )
      .bind(email, id),
    db
      .prepare(
        'UPDATE users SET last_seen_at = ? WHERE id = (SELECT user_id FROM emails WHERE email = ?)',
      )
      .bind(now, email),
    db
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, last_used_at) SELECT ?, user_id, ? FROM emails WHERE email = ?',
      )
      .bind(await hashToken(token), now, email),
  ]);

  return token;
};

export const authenticate = async (
  db: D1Database,
  token: string,
): Promise<{ user: User; session: string } | null> => {
  if (!token) return null;
  const session = await hashToken(token);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT users.id, ${EMAILS}, sessions.last_used_at AS lastUsedAt,
         EXISTS (SELECT 1 FROM administrators JOIN emails USING (email) WHERE user_id = users.id) AS administrator
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ? AND sessions.last_used_at > ?`,
    )
    .bind(session, now - SESSION_MS)
    .first<SessionRow>();
  if (!row) return null;

  // Once a day is enough to tell which accounts are in use.
  if (row.lastUsedAt < now - DAY_MS)
    await db.batch([
      db
        .prepare('UPDATE sessions SET last_used_at = ? WHERE token_hash = ?')
        .bind(now, session),
      db
        .prepare('UPDATE users SET last_seen_at = ? WHERE id = ?')
        .bind(now, row.id),
    ]);

  return {
    user: {
      id: row.id,
      emails: parseEmails(row).emails,
      administrator: row.administrator === 1,
    },
    session,
  };
};

export const endSession = (db: D1Database, session: string) =>
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(session).run();

export const claimDevice = (
  db: D1Database,
  session: string,
  device: PushDevice,
) => saveDevice(db, device, session);

/** Sessions, links and requests go with the user. The organizer's registrations stay. */
export const deleteUser = (db: D1Database, id: string) => {
  const theirs = 'WHERE email IN (SELECT email FROM emails WHERE user_id = ?)';

  return db.batch([
    db.prepare(`DELETE FROM sign_in_codes ${theirs}`).bind(id),
    db.prepare(`DELETE FROM administrators ${theirs}`).bind(id),
    db.prepare('DELETE FROM users WHERE id = ?').bind(id),
  ]);
};
