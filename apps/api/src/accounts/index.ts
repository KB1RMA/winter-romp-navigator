import {
  type Access,
  AccessSetting,
  AddAdministrator,
  type Administrator,
  ApproveAccess,
  AskForAccess,
  ImportRegistrations,
  PushDevice,
  type SignInOptions,
} from '@romp/shared';
import { Hono } from 'hono';
import { saveDevice } from '../push';
import {
  accessMode,
  accessRequests,
  accountOf,
  answerRequest,
  askForAccess,
  notifyAdministrators,
  requestOf,
  setAccessMode,
} from './access';
import { isReviewAddress } from './codes';
import { eventYear } from './event-year';
import {
  type AccountsApp,
  administrator,
  currentUser,
  fail,
  organizerKey,
  parseBody,
  signedIn,
} from './http';
import {
  allRegistrations,
  importRegistrations,
  link,
  unlink,
} from './registrations';
import { removePasskey } from './passkeys';
import { deleteUser, endSession } from './sessions';
import { signInOptions } from './sign-in';

export { purge } from './purge';

/** Sign-in, registrations and who may have the map. See docs/accounts.md. */
export const accounts = new Hono<AccountsApp>();

accounts.get('/sign-in/options', (c) =>
  c.json<SignInOptions>(signInOptions(c.env)),
);

// A session that ended gets the same answer as none, never an error: see docs/accounts.md > No signal.
accounts.get('/access', async (c) => {
  const user = await currentUser(c);
  if (user) return c.json<Access>((await accountOf(c.env.DB, user)).access);
  const mode = await accessMode(c.env.DB);

  return c.json<Access>({ mode, allowed: mode === 'open' });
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

accounts.put('/account/access-request', signedIn, async (c) => {
  const asked = await askForAccess(
    c.env.DB,
    c.var.user.id,
    await parseBody(c, AskForAccess),
  );
  if (!asked) throw fail(409, 'Your request was already answered');
  if (asked.isNew) c.executionCtx.waitUntil(notifyAdministrators(c.env));

  return c.json(await accountOf(c.env.DB, c.var.user));
});

// Administrators
accounts.get('/admin/access-requests', signedIn, administrator, async (c) =>
  c.json(await accessRequests(c.env.DB)),
);

accounts.post(
  '/admin/access-requests/:userId/approve',
  signedIn,
  administrator,
  async (c) => {
    const userId = c.req.param('userId');
    const { registrationId } = await parseBody(c, ApproveAccess);
    if (!(await requestOf(c.env.DB, userId, eventYear())))
      throw fail(404, 'Request not found');
    if (
      registrationId !== undefined &&
      !(await link(c.env.DB, userId, registrationId, eventYear()))
    )
      throw fail(404, 'Registration not found');
    await answerRequest(c.env.DB, userId, 'approved');

    return c.body(null, 204);
  },
);

accounts.post(
  '/admin/access-requests/:userId/decline',
  signedIn,
  administrator,
  async (c) => {
    if (!(await answerRequest(c.env.DB, c.req.param('userId'), 'declined')))
      throw fail(404, 'Request not found');

    return c.body(null, 204);
  },
);

accounts.get('/admin/registrations', signedIn, administrator, async (c) =>
  c.json(await allRegistrations(c.env.DB, eventYear())),
);

accounts.post(
  '/admin/registrations/import',
  signedIn,
  administrator,
  async (c) => {
    const request = await parseBody(c, ImportRegistrations);
    if (request.year < eventYear())
      throw fail(400, 'Registrations for past events are not kept');

    return c.json(await importRegistrations(c.env.DB, request));
  },
);

accounts.put(
  '/admin/registrations/:id/links/:userId',
  signedIn,
  administrator,
  async (c) => {
    const { id, userId } = c.req.param();
    if (!(await link(c.env.DB, userId, Number(id), eventYear())))
      throw fail(404, 'Person or registration not found');

    return c.body(null, 204);
  },
);

accounts.delete(
  '/admin/registrations/:id/links/:userId',
  signedIn,
  administrator,
  async (c) => {
    const { id, userId } = c.req.param();
    await unlink(c.env.DB, userId, Number(id));

    return c.body(null, 204);
  },
);

// The organizer key
accounts.get('/admin/administrators', organizerKey, async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, email, added_at AS addedAt FROM administrators ORDER BY email',
  ).all<Administrator>();

  return c.json(results);
});

accounts.post('/admin/administrators', organizerKey, async (c) => {
  const { email } = await parseBody(c, AddAdministrator);
  // Its code never changes, and is written down in the stores' review notes.
  if (isReviewAddress(c.env, email))
    throw fail(409, 'The address for app review cannot be an administrator');
  const added = await c.env.DB.prepare(
    `INSERT INTO administrators (email, added_at) VALUES (?, ?)
     ON CONFLICT (email) DO UPDATE SET email = excluded.email
     RETURNING id, email, added_at AS addedAt`,
  )
    .bind(email, Date.now())
    .first<Administrator>();

  return c.json(added, 201);
});

accounts.delete('/admin/administrators/:id', organizerKey, async (c) => {
  await c.env.DB.prepare('DELETE FROM administrators WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();

  return c.body(null, 204);
});

accounts.put('/admin/access', organizerKey, async (c) => {
  const { mode } = await parseBody(c, AccessSetting);
  await setAccessMode(c.env.DB, mode);

  return c.json({ mode });
});
