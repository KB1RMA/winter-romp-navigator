import {
  type Access,
  AccessSetting,
  AddAdministrator,
  type Administrator,
  ApproveAccess,
  AskForAccess,
  FinishSignIn,
  ImportRegistrations,
  PushDevice,
  type SignedIn,
  StartSignIn,
} from '@romp/shared';
import { Hono } from 'hono';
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
import { emailProblem, emailSender } from './email';
import { eventYear } from './event-year';
import {
  type AccountsApp,
  administrator,
  currentUser,
  fail,
  organizerKey,
  parseBody,
  signedIn,
  signInLimit,
  wrongGuess,
} from './http';
import {
  allRegistrations,
  importRegistrations,
  link,
  unlink,
} from './registrations';
import {
  authenticate,
  claimDevice,
  deleteUser,
  endSession,
  startSession,
} from './sessions';
import { finishSignIn, startSignIn } from './sign-in';

export { purge } from './purge';

/** Sign-in, registrations and who may have the map. See docs/accounts.md. */
export const accounts = new Hono<AccountsApp>();

accounts.post('/sign-in', signInLimit, async (c) => {
  const { email } = await parseBody(c, StartSignIn);
  const send = emailSender(c.env);
  if (!send) throw fail(503, 'Signing in is not set up yet');
  const started = await startSignIn(c.env.DB, send, email).catch(
    (error: unknown) => {
      console.error('Sign-in email was not sent', emailProblem(error));
      throw fail(503, 'Could not send the email, try again');
    },
  );
  if (!started) throw fail(429, 'Too many codes, try again in an hour');

  return c.json(started, 202);
});

accounts.post('/sign-in/verify', async (c) => {
  const { requestId, code } = await parseBody(c, FinishSignIn);
  const email = await finishSignIn(c.env.DB, requestId, code);
  if (!email) throw await wrongGuess(c, 'Wrong or expired code');
  const token = await startSession(c.env.DB, email);
  const session = await authenticate(c.env.DB, token);
  if (!session) throw new Error('Session was not saved');

  return c.json<SignedIn>({
    token,
    account: await accountOf(c.env.DB, session.user),
  });
});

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
  await deleteUser(c.env.DB, c.var.user.id);

  return c.body(null, 204);
});

accounts.delete('/account/session', signedIn, async (c) => {
  await endSession(c.env.DB, c.var.session);

  return c.body(null, 204);
});

accounts.put('/account/device', signedIn, async (c) => {
  await claimDevice(c.env.DB, c.var.session, await parseBody(c, PushDevice));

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
