import {
  type AccessRequestStatus,
  describeVehicle,
  type RegisteredUser,
  type Vehicle,
} from '@romp/shared';
import { eventYear } from './event-year';
import { allRegistrations } from './registrations';
import { roleMembers } from './roles';
import { PROVEN_EMAIL } from './sessions';

type Row = {
  userId: string;
  email: string | null;
  asked: string;
  answer: AccessRequestStatus;
  createdAt: number;
};

/** What each account says it drives, by user id, written as their group sees it. */
const driven = async (db: D1Database) => {
  const { results } = await db
    .prepare('SELECT user_id AS userId, year, model, color FROM vehicles')
    .all<Pick<Vehicle, 'year' | 'model' | 'color'> & { userId: string }>();

  return new Map(
    results.map(({ userId, ...vehicle }) => [userId, describeVehicle(vehicle)]),
  );
};

/** Everyone with an account, by name and then address. */
export const registeredUsers = async (env: Env): Promise<RegisteredUser[]> => {
  const year = eventYear();
  const [{ results }, registrations, members, vehicles] = await Promise.all([
    env.DB.prepare(
      `SELECT "user"."id" AS userId, ${PROVEN_EMAIL}, COALESCE(NULLIF(asked.name, ''), "user"."name") AS asked,
         COALESCE(asked.status, 'pending') AS answer,
         CAST(unixepoch("user"."createdAt", 'subsec') * 1000 AS INTEGER) AS createdAt
       FROM "user"
       LEFT JOIN join_requests AS asked ON asked.user_id = "user"."id" AND asked.year = ?`,
    )
      .bind(year)
      .all<Row>(),
    allRegistrations(env.DB, year),
    roleMembers(env),
    driven(env.DB),
  ]);

  return results
    .map(({ userId, email, asked, answer, createdAt }) => {
      const theirs = registrations.filter(({ users }) =>
        users.some(({ id }) => id === userId),
      );
      const roles = members
        .filter((member) => member.email === email?.toLowerCase())
        .map(({ id, role }) => ({ id, role }));

      return {
        userId,
        email,
        name: theirs[0]?.name ?? asked,
        // What they said themselves, then what any registration says.
        vehicles: [
          ...new Set(
            [
              vehicles.get(userId),
              ...theirs.map(({ vehicle }) => vehicle),
            ].filter((vehicle): vehicle is string => Boolean(vehicle)),
          ),
        ],
        // The same rule as who is let in: see `decide` in ./access.ts.
        status: roles.length > 0 || theirs.length > 0 ? 'approved' : answer,
        roles,
        createdAt,
      };
    })
    .sort((a, b) =>
      (a.name || (a.email ?? '')).localeCompare(b.name || (b.email ?? '')),
    );
};
