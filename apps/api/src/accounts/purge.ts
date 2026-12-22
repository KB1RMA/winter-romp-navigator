import { expireReports } from '../reports/store';
import { eventYear } from './event-year';
import { DAY_MS, SESSION_MS } from './sessions';

const CODE_KEPT_MS = 60 * 60_000;
/** Long enough to skip one event and keep the account. */
const UNUSED_ACCOUNT_MS = 548 * DAY_MS;

/** Deletes what docs/accounts.md > Personal data and docs/reports.md say is not kept. */
export const purge = (db: D1Database, now = Date.now()) => {
  const year = eventYear(new Date(now));
  const remove = (from: string, value: number) =>
    db.prepare(`DELETE FROM ${from} < ?`).bind(value);

  return db.batch([
    remove('sign_in_codes WHERE created_at', now - CODE_KEPT_MS),
    remove('sessions WHERE last_used_at', now - SESSION_MS),
    remove('users WHERE last_seen_at', now - UNUSED_ACCOUNT_MS),
    remove('access_requests WHERE year', year),
    remove('registrations WHERE year', year),
    ...expireReports(db, now),
  ]);
};
