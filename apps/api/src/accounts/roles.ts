/**
 * Who may do what. A role is a set of permissions, and code asks only about permissions, so a new
 * role is new rows. See docs/accounts.md > Roles.
 */
import type { Permission, Role, RoleMember } from '@romp/shared';

export const ADMIN = 'admin';

/** From the ADMIN_EMAILS setting, which lists addresses with commas between them. */
export const configuredAdministrators = ({ ADMIN_EMAILS }: Env) =>
  (ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

/** Pass only an address that is proven to be theirs. */
export const rolesOf = async (env: Env, email: string) => {
  const { results } = await env.DB.prepare(
    'SELECT role_id AS role FROM role_members WHERE email = ?',
  )
    .bind(email.toLowerCase())
    .all<{ role: string }>();
  const stored = results.map(({ role }) => role);

  return configuredAdministrators(env).includes(email.toLowerCase())
    ? [...new Set([ADMIN, ...stored])]
    : stored;
};

export const permissionsOf = async (db: D1Database, roles: string[]) => {
  if (roles.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT DISTINCT permission_id AS permission FROM role_permissions
       WHERE role_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(roles))
    .all<{ permission: Permission }>();

  return results.map(({ permission }) => permission);
};

/** Takes the permission, then the configured administrators as a JSON list. */
export const EMAILS_WITH_PERMISSION = `
  SELECT email FROM role_members JOIN role_permissions USING (role_id) WHERE permission_id = ?
  UNION SELECT value FROM json_each(?)`;

/** Every address that may do this. Configured administrators may do anything. */
export const emailsWith = async (env: Env, permission: Permission) => {
  const { results } = await env.DB.prepare(EMAILS_WITH_PERMISSION)
    .bind(permission, JSON.stringify(configuredAdministrators(env)))
    .all<{ email: string }>();

  return results.map(({ email }) => email);
};

export const allRoles = async (db: D1Database): Promise<Role[]> => {
  const [{ results: roles }, { results: granted }] = await Promise.all([
    db.prepare('SELECT id, name FROM roles ORDER BY name').all<Role>(),
    db
      .prepare(
        'SELECT role_id AS role, permission_id AS permission FROM role_permissions',
      )
      .all<{ role: string; permission: Permission }>(),
  ]);

  return roles.map(({ id, name }) => ({
    id,
    name,
    permissions: granted
      .filter(({ role }) => role === id)
      .map(({ permission }) => permission),
  }));
};

/** Configured administrators first. They have no row, so they cannot be removed here. */
export const roleMembers = async (env: Env): Promise<RoleMember[]> => {
  const { results } = await env.DB.prepare(
    'SELECT id, email, role_id AS role, added_at AS addedAt FROM role_members ORDER BY email, role_id',
  ).all<RoleMember>();
  const configured = configuredAdministrators(env);

  return [
    ...configured.map((email) => ({
      id: null,
      email,
      role: ADMIN,
      addedAt: null,
    })),
    ...results.filter(
      ({ email, role }) => role !== ADMIN || !configured.includes(email),
    ),
  ];
};

/** Null when there is no such role. Adding it again changes nothing. */
export const addRole = async (db: D1Database, email: string, role: string) =>
  db
    .prepare(
      `INSERT INTO role_members (email, role_id, added_at)
       SELECT ?1, id, ?3 FROM roles WHERE id = ?2
       ON CONFLICT (email, role_id) DO UPDATE SET email = excluded.email
       RETURNING id, email, role_id AS role, added_at AS addedAt`,
    )
    .bind(email, role, Date.now())
    .first<RoleMember>();
