import { expireReports } from '../reports/store';
import { DAY_MS } from './auth';
import { HOUR_MS } from './codes';
import { eventYear } from './event-year';
import { deleteUser } from './sessions';

/** Long enough to skip one event and keep the account. */
const UNUSED_ACCOUNT_MS = 548 * DAY_MS;
/** Each takes several queries, and the free Workers plan allows 50 per run. */
const TOLD_PER_RUN = 3;

/** Someone who was made an administrator stays one, and can sign in again. */
const deleteUnusedAccounts = async (env: Env, now: number) => {
  const unused = new Date(now - UNUSED_ACCOUNT_MS).toISOString();
  // These providers want to hear about it, which the library sees to one account at a time.
  const connected = `EXISTS (SELECT 1 FROM "account"
    WHERE "userId" = "user"."id" AND "providerId" IN ('apple', 'facebook'))`;
  await env.DB.prepare(
    `DELETE FROM "user" WHERE "updatedAt" < ? AND NOT ${connected}`,
  )
    .bind(unused)
    .run();
  const { results } = await env.DB.prepare(
    `SELECT "id" FROM "user" WHERE "updatedAt" < ? AND ${connected} LIMIT ?`,
  )
    .bind(unused, TOLD_PER_RUN)
    .all<{ id: string }>();
  await Promise.all(
    results.map(({ id }) =>
      deleteUser(env, { id, email: null, administrator: false }),
    ),
  );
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
    remove('"verification" WHERE "expiresAt"', today),
    remove('"session" WHERE "expiresAt"', today),
    remove('join_requests WHERE year', year),
    remove('registrations WHERE year', year),
    ...expireReports(db, now),
  ]);
  await deleteUnusedAccounts(env, now);
};
