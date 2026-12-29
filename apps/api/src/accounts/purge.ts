import { expireReports } from '../reports/store';
import { DAY_MS } from './auth';
import { HOUR_MS } from './codes';
import { eventYear } from './event-year';
import { type ConnectedAccount, revokeLater } from './providers';

/** Long enough to skip one event and keep the account. */
const UNUSED_ACCOUNT_MS = 548 * DAY_MS;
/** The free Workers plan allows 50 requests to other servers per run, and each may need two. */
const TOLD_PER_RUN = 20;

/** Someone who was made an administrator stays one, and can sign in again. */
const deleteUnusedAccounts = async (env: Env, now: number) => {
  const unused = new Date(now - UNUSED_ACCOUNT_MS).toISOString();
  const connected = `SELECT "userId" FROM "account" WHERE "providerId" IN ('apple', 'facebook')`;
  await env.DB.prepare(
    `DELETE FROM "user" WHERE "updatedAt" < ? AND "id" NOT IN (${connected})`,
  )
    .bind(unused)
    .run();

  // These providers want to hear about it. Whoever is left waits for tomorrow's run.
  const { results: users } = await env.DB.prepare(
    'SELECT "id" FROM "user" WHERE "updatedAt" < ? ORDER BY "updatedAt" LIMIT ?',
  )
    .bind(unused, TOLD_PER_RUN)
    .all<{ id: string }>();
  if (users.length === 0) return;
  const ids = users.map(({ id }) => id);
  const these = `(${ids.map(() => '?').join(', ')})`;
  const [accounts] = await env.DB.batch<ConnectedAccount>([
    env.DB.prepare(
      `SELECT "providerId", "accountId", "refreshToken" FROM "account" WHERE "userId" IN ${these}`,
    ).bind(...ids),
    env.DB.prepare(`DELETE FROM "user" WHERE "id" IN ${these}`).bind(...ids),
  ]);
  accounts?.results.forEach((account) => {
    revokeLater(env, account);
  });
};

/** Deletes what docs/accounts.md > Personal data and docs/reports.md say is not kept. */
export const purge = async (env: Env, now = Date.now()) => {
  const db = env.DB;
  const year = eventYear(new Date(now));
  const remove = (from: string, value: number | string) =>
    db.prepare(`DELETE FROM ${from} < ?`).bind(value);
  const today = new Date(now).toISOString();

  await db.batch([
    remove('sent_codes WHERE sent_at', now - HOUR_MS),
    remove('sign_up_emails WHERE sent_at', now - DAY_MS),
    remove('"verification" WHERE "expiresAt"', today),
    remove('"session" WHERE "expiresAt"', today),
    // From before migration 0006. The previous version can write here until this one is live.
    db.prepare('DELETE FROM users'),
    db.prepare('DELETE FROM sign_in_codes'),
    remove('join_requests WHERE year', year),
    remove('registrations WHERE year', year),
    ...expireReports(db, now),
  ]);
  await deleteUnusedAccounts(env, now);
};
