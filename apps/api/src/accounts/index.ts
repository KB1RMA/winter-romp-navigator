import {
  ApproveAccess,
  AskForAccess,
  GiveRole,
  ImportRegistrations,
  NotificationChanges,
  PushDevice,
  Vehicle,
  type Access,
  type Roles,
  type SignInOptions,
} from '@romp/shared';
import { type Context, Hono } from 'hono';
import { requireAllowedText } from '../guards';
import { saveDevice } from '../push';
import {
  accessRequests,
  accountOf,
  answerRequest,
  askForAccess,
  shutOut,
} from './access';
import { isReviewAddress } from './codes';
import { eventYear } from './event-year';
import {
  type AccountsApp,
  currentUser,
  fail,
  parseBody,
  permitted,
  signedIn,
} from './http';
import { notifyOfApproval, notifyOfJoinRequest } from './notices';
import { saveNotificationSettings } from './preferences';
import {
  allRegistrations,
  importRegistrations,
  link,
  unlink,
} from './registrations';
import { removePasskey } from './passkeys';
import { addRole, ADMIN, allRoles, roleMembers } from './roles';
import { deleteUser, endSession } from './sessions';
import { signInOptions } from './sign-in';
import { registeredUsers } from './users';
import { saveVehicle } from './vehicles';

export { purge } from './purge';

/** Sign-in, registrations and who may have the map. See docs/accounts.md. */
export const accounts = new Hono<AccountsApp>();

accounts.get('/sign-in/options', (c) =>
  c.json<SignInOptions>(signInOptions(c.env)),
);

// A session that ended gets the same answer as none, never an error: see docs/accounts.md > No signal.
accounts.get('/access', async (c) => {
  const user = await currentUser(c);

  return c.json<Access>(
    user ? (await accountOf(c.env.DB, user)).access : { allowed: false },
  );
});

accounts.get('/account', signedIn, async (c) =>
  c.json(await accountOf(c.env.DB, c.var.user)),
);

accounts.delete('/account', signedIn, async (c) => {
  await deleteUser(c.env, c.var.user);

  return c.body(null, 204);
});

accounts.delete('/account/session', signedIn, async (c) => {
  await endSession(c.env.DB, c.var.session);

  return c.body(null, 204);
});

accounts.delete('/account/passkeys/:id', signedIn, async (c) => {
  const { user } = c.var;
  if (!(await removePasskey(c.env.DB, user.id, c.req.param('id'))))
    throw fail(404, 'Passkey not found');

  return c.body(null, 204);
});

accounts.put('/account/device', signedIn, async (c) => {
  await saveDevice(c.env.DB, await parseBody(c, PushDevice), c.var.session);

  return c.body(null, 204);
});

accounts.put('/account/notifications', signedIn, async (c) => {
  await saveNotificationSettings(
    c.env.DB,
    c.var.user.id,
    await parseBody(c, NotificationChanges),
  );

  return c.json(await accountOf(c.env.DB, c.var.user));
});

accounts.put('/account/vehicle', signedIn, async (c) => {
  const vehicle = await parseBody(c, Vehicle);
  requireAllowedText(vehicle.model, vehicle.color);
  await saveVehicle(c.env.DB, c.var.user.id, vehicle);

  return c.json(await accountOf(c.env.DB, c.var.user));
});

accounts.put('/account/access-request', signedIn, async (c) => {
  const profile = await parseBody(c, AskForAccess);
  if (profile.vehicle)
    requireAllowedText(profile.vehicle.model, profile.vehicle.color);
  const asked = await askForAccess(c.env.DB, c.var.user.id, profile);
  if (!asked) throw fail(409, 'Your request was already answered');
  if (asked.isNew) c.executionCtx.waitUntil(notifyOfJoinRequest(c.env));

  return c.json(await accountOf(c.env.DB, c.var.user));
});

/**
 * Makes a change and notifies everyone it let in. An approval, a registration and a role all
 * do that, so this compares who was shut out before and after.
 */
const tellingThoseLetIn = async <T>(
  c: Context<AccountsApp>,
  change: () => Promise<T>,
) => {
  const before = await shutOut(c.env);
  const result = await change();
  const after = new Set(await shutOut(c.env));
  c.executionCtx.waitUntil(
    notifyOfApproval(
      c.env,
      before.filter((userId) => !after.has(userId)),
    ),
  );

  return result;
};

// Administrators
accounts.get(
  '/admin/access-requests',
  signedIn,
  permitted('people'),
  async (c) => c.json(await accessRequests(c.env)),
);

accounts.post(
  '/admin/access-requests/:userId/approve',
  signedIn,
  permitted('people'),
  async (c) => {
    const userId = c.req.param('userId');
    const { registrationId } = await parseBody(c, ApproveAccess);
    await tellingThoseLetIn(c, async () => {
      if (
        registrationId !== undefined &&
        !(await link(c.env.DB, userId, registrationId, eventYear()))
      )
        throw fail(404, 'Registration not found');
      if (!(await answerRequest(c.env.DB, userId, 'approved')))
        throw fail(404, 'Person not found');
    });

    return c.body(null, 204);
  },
);

accounts.post(
  '/admin/access-requests/:userId/decline',
  signedIn,
  permitted('people'),
  async (c) => {
    if (!(await answerRequest(c.env.DB, c.req.param('userId'), 'declined')))
      throw fail(404, 'Person not found');

    return c.body(null, 204);
  },
);

accounts.get('/admin/registrations', signedIn, permitted('people'), async (c) =>
  c.json(await allRegistrations(c.env.DB, eventYear())),
);

accounts.post(
  '/admin/registrations/import',
  signedIn,
  permitted('people'),
  async (c) => {
    const request = await parseBody(c, ImportRegistrations);
    if (request.year < eventYear())
      throw fail(400, 'Registrations for past events are not kept');

    return c.json(
      await tellingThoseLetIn(c, () => importRegistrations(c.env.DB, request)),
    );
  },
);

accounts.put(
  '/admin/registrations/:id/links/:userId',
  signedIn,
  permitted('people'),
  async (c) => {
    const { id, userId } = c.req.param();
    const linked = await tellingThoseLetIn(c, () =>
      link(c.env.DB, userId, Number(id), eventYear()),
    );
    if (!linked) throw fail(404, 'Person or registration not found');

    return c.body(null, 204);
  },
);

accounts.delete(
  '/admin/registrations/:id/links/:userId',
  signedIn,
  permitted('people'),
  async (c) => {
    const { id, userId } = c.req.param();
    await unlink(c.env.DB, userId, Number(id));

    return c.body(null, 204);
  },
);

accounts.get('/admin/users', signedIn, permitted('people'), async (c) =>
  c.json(await registeredUsers(c.env)),
);

// Roles
accounts.get('/admin/roles', signedIn, permitted('roles'), async (c) => {
  const [roles, members] = await Promise.all([
    allRoles(c.env.DB),
    roleMembers(c.env),
  ]);

  return c.json<Roles>({ roles, members });
});

accounts.post(
  '/admin/roles/members',
  signedIn,
  permitted('roles'),
  async (c) => {
    const { email, role } = await parseBody(c, GiveRole);
    // Its code never changes, and is written down in the stores' review notes.
    if (isReviewAddress(c.env, email))
      throw fail(409, 'The address for app review cannot have a role');
    const added = await tellingThoseLetIn(c, () =>
      addRole(c.env.DB, email, role),
    );
    if (!added) throw fail(404, 'No such role');

    return c.json(added, 201);
  },
);

accounts.delete(
  '/admin/roles/members/:id',
  signedIn,
  permitted('roles'),
  async (c) => {
    const found = await c.env.DB.prepare(
      'SELECT email, role_id AS role FROM role_members WHERE id = ?',
    )
      .bind(Number(c.req.param('id')))
      .first<{ email: string; role: string }>();
    if (!found) throw fail(404, 'Not found');
    // Or the last administrator could lock everyone out.
    if (found.role === ADMIN && found.email === c.var.user.email)
      throw fail(409, 'Another administrator has to remove your own role');
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM role_members WHERE id = ?').bind(
        Number(c.req.param('id')),
      ),
      // Or a return to the previous version would give it back.
      c.env.DB.prepare(
        'DELETE FROM administrators WHERE email = ? AND ? = ?',
      ).bind(found.email, found.role, ADMIN),
    ]);

    return c.body(null, 204);
  },
);
