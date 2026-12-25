import type {
  ImportRegistrations,
  ImportSummary,
  Registration,
  RegistrationDetails,
  RegistrationEntry,
} from '@romp/shared';
import { PROVEN_EMAIL, type User } from './sessions';

const COLUMNS = 'id, year, name, vehicle, party_size AS partySize';

/** Everything registered under their address, plus what an administrator linked. */
export const registrationsOf = (
  db: D1Database,
  { id, email }: User,
  year: number,
) =>
  db
    .prepare(
      `SELECT ${COLUMNS} FROM registrations
       WHERE year = ?1 AND (
         email = ?3
         OR id IN (SELECT registration_id FROM registration_links WHERE user_id = ?2))
       ORDER BY id`,
    )
    .bind(year, id, email)
    .all<Registration>();

type LinkedUser = {
  id: string;
  email: string | null;
  via: 'email' | 'administrator';
  registrationId: number;
};

export const allRegistrations = async (
  db: D1Database,
  year: number,
): Promise<RegistrationDetails[]> => {
  const [registrations, users] = await Promise.all([
    db
      .prepare(
        `SELECT ${COLUMNS}, entry_id AS entryId, email FROM registrations WHERE year = ? ORDER BY name, id`,
      )
      .bind(year)
      .all<Omit<RegistrationDetails, 'users'>>(),
    db
      .prepare(
        `SELECT registrations.id AS registrationId, "user"."id", ${PROVEN_EMAIL}, 'email' AS via
         FROM registrations
         JOIN "user" ON "user"."email" = registrations.email AND "user"."emailVerified" = 1
         WHERE registrations.year = ?1
         UNION ALL
         SELECT registrations.id, "user"."id", ${PROVEN_EMAIL}, 'administrator'
         FROM registration_links
         JOIN "user" ON "user"."id" = registration_links.user_id
         JOIN registrations ON registrations.id = registration_links.registration_id
         WHERE registrations.year = ?1
           AND NOT ("user"."email" = registrations.email AND "user"."emailVerified" = 1)`,
      )
      .bind(year)
      .all<LinkedUser>(),
  ]);
  const byRegistration = Map.groupBy(
    users.results,
    ({ registrationId }) => registrationId,
  );

  return registrations.results.map((registration) => ({
    ...registration,
    users: (byRegistration.get(registration.id) ?? []).map(
      ({ registrationId: _, ...user }) => user,
    ),
  }));
};

/** False if there is no such user or registration. */
export const link = async (
  db: D1Database,
  userId: string,
  registrationId: number,
  year: number,
) => {
  const { results } = await db
    .prepare(
      `INSERT INTO registration_links (user_id, registration_id)
       SELECT "user"."id", registrations.id FROM "user", registrations
       WHERE "user"."id" = ? AND registrations.id = ? AND registrations.year = ?
       ON CONFLICT DO UPDATE SET user_id = excluded.user_id
       RETURNING user_id`,
    )
    .bind(userId, registrationId, year)
    .all();

  return results.length > 0;
};

export const unlink = (
  db: D1Database,
  userId: string,
  registrationId: number,
) =>
  db
    .prepare(
      'DELETE FROM registration_links WHERE user_id = ? AND registration_id = ?',
    )
    .bind(userId, registrationId)
    .run();

const isSame = (a: RegistrationEntry, b: RegistrationEntry) =>
  a.email === b.email &&
  a.name === b.name &&
  a.vehicle === b.vehicle &&
  a.partySize === b.partySize;

export const importRegistrations = async (
  db: D1Database,
  { year, entries, removeMissing, dryRun }: ImportRegistrations,
): Promise<ImportSummary> => {
  const { results } = await db
    .prepare(
      'SELECT entry_id AS entryId, email, name, vehicle, party_size AS partySize FROM registrations WHERE year = ?',
    )
    .bind(year)
    .all<RegistrationEntry>();
  const saved = new Map(results.map((entry) => [entry.entryId, entry]));
  const given = new Set(entries.map(({ entryId }) => entryId));
  const added = entries.filter(({ entryId }) => !saved.has(entryId));
  const updated = entries.filter((entry) => {
    const before = saved.get(entry.entryId);

    return before && !isSame(before, entry);
  });
  const missing = results.filter(({ entryId }) => !given.has(entryId));

  if (!dryRun)
    // One batch, so a failure changes nothing. Updating in place keeps links made by hand.
    await db.batch([
      db
        .prepare(
          `INSERT INTO registrations (year, entry_id, email, name, vehicle, party_size)
           SELECT ?, value ->> 'entryId', value ->> 'email', value ->> 'name', value ->> 'vehicle', value ->> 'partySize'
           FROM json_each(?) WHERE true
           ON CONFLICT (year, entry_id) DO UPDATE SET
             email = excluded.email, name = excluded.name, vehicle = excluded.vehicle, party_size = excluded.party_size`,
        )
        .bind(year, JSON.stringify([...added, ...updated])),
      db
        .prepare(
          'DELETE FROM registrations WHERE year = ? AND entry_id IN (SELECT value FROM json_each(?))',
        )
        .bind(
          year,
          JSON.stringify(
            removeMissing ? missing.map(({ entryId }) => entryId) : [],
          ),
        ),
    ]);

  return {
    added: added.length,
    updated: updated.length,
    unchanged: entries.length - added.length - updated.length,
    missing: missing.length,
  };
};
