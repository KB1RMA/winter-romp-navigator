/**
 * What people are told: administrators about requests and accounts, never saying whose, and
 * everyone else when they are let in.
 */
import { GET_MAP_PATH } from '../pages';
import { isWaiting } from '@romp/shared';
import { queueForAdministrators, queueForUsers } from '../push';
import { accessRequests } from './access';
import { emailProblem, emailSender } from './email';
import { emailsWith } from './roles';
import { PROVEN_EMAIL } from './sessions';

type Notice = { title: string; body: string };

/** Sign-in codes share the email service's daily limit, so sign-ups get only this much of it. */
export const SIGN_UP_EMAILS_PER_DAY = 20;
const DAY_MS = 24 * 60 * 60_000;

const JOIN_REQUEST: Notice = {
  title: 'Someone asked to join',
  body: 'Open the app to answer.',
};

const joinRequestEmail = ({ MAP_URL }: Env): Notice => ({
  ...JOIN_REQUEST,
  body: `Open the app to answer, or answer on the website:\n${MAP_URL}/admin/people`,
});

const SIGN_UP: Notice = {
  title: 'Someone signed up',
  body: 'A new account was created. To stop these emails, turn off New sign-ups under Account, in the latest version of the app.',
};

/** Addresses that may answer requests to join, less those who turned this notice off. */
const wanting = async (env: Env, column: 'join_requests' | 'sign_ups') => {
  const [emails, { results }] = await Promise.all([
    emailsWith(env, 'people'),
    env.DB.prepare(
      `SELECT lower("user"."email") AS email FROM notification_settings
       JOIN "user" ON "user"."id" = user_id AND "user"."emailVerified" = 1
       WHERE ${column} = 0`,
    ).all<{ email: string }>(),
  ]);
  const off = new Set(results.map(({ email }) => email));

  return emails.filter((email) => !off.has(email.toLowerCase()));
};

const emailEach = async (env: Env, to: string[], { title, body }: Notice) => {
  if (to.length === 0) return;
  const send = emailSender(env);

  if (!send) {
    console.warn('Email is not set up, so nobody was sent', title);

    return;
  }

  // One at a time: email services refuse a burst. A failure does not stop the rest.
  const problems = await to.reduce<Promise<string[]>>(
    async (earlier, email) => {
      const found = await earlier;

      try {
        await send({ to: email, subject: title, text: body });

        return found;
      } catch (error) {
        return [...found, emailProblem(error)];
      }
    },
    Promise.resolve([]),
  );
  if (problems.length > 0)
    console.error('Some emails were not sent', title, problems);
};

/** By push, or by email if no administrator who wants it has a phone set up. */
export const notifyOfJoinRequest = async (env: Env) => {
  const badge = (await accessRequests(env)).filter(isWaiting).length;
  if ((await queueForAdministrators(env, { ...JOIN_REQUEST, badge })) > 0)
    return;
  await emailEach(
    env,
    await wanting(env, 'join_requests'),
    joinRequestEmail(env),
  );
};

/** False once the day's share is used up. Counted and saved in one statement: see ./codes.ts. */
const countSignUpEmail = async (db: D1Database) => {
  const now = Date.now();
  const { meta } = await db
    .prepare(
      `INSERT INTO sign_up_emails (sent_at)
       SELECT ?1 WHERE (SELECT COUNT(*) FROM sign_up_emails WHERE sent_at > ?2) < ?3`,
    )
    .bind(now, now - DAY_MS, SIGN_UP_EMAILS_PER_DAY)
    .run();

  return meta.changes > 0;
};

/**
 * By email only. An administrator is not told about their own account. Past the day's limit
 * nothing is sent: everyone is still listed under People.
 */
export const notifyOfSignUp = async (env: Env, newAddress: string) => {
  const wanted = (await wanting(env, 'sign_ups')).filter(
    (email) => email.toLowerCase() !== newAddress.toLowerCase(),
  );
  const counted = await Promise.all(
    wanted.map(async (email) => ({
      email,
      allowed: await countSignUpEmail(env.DB),
    })),
  );
  await emailEach(
    env,
    counted.flatMap(({ email, allowed }) => (allowed ? [email] : [])),
    SIGN_UP,
  );
};

/** An import can let in many people at once, and sign-in codes need the rest of the day's emails. */
export const APPROVAL_EMAILS_AT_ONCE = 20;

/** Whether people sign in to the map's website with their account: see wrangler.jsonc. */
export const letsMembersOnMap = ({ MAP_MEMBERS }: { MAP_MEMBERS: string }) =>
  MAP_MEMBERS === 'on';

const approval = (env: Env) => ({
  title: "You're in. Download your trail map",
  push: 'The organizers approved your account. Tap to download the map while you have a signal.',
  email: `The organizers approved your No Whining account.

One step is left: download the trail map to your device while you have a signal. There may be none on the trails.

Open this link on the phone or tablet that has the app:
${env.PUBLIC_URL}${GET_MAP_PATH}
${
  letsMembersOnMap(env)
    ? `
To see the map in a browser, sign in there with the same account:\n${env.MAP_URL}
`
    : ''
}
You get this email because you made an account with this address.`,
});

/** By push and email, both of which lead to the map download. */
export const notifyOfApproval = async (env: Env, userIds: string[]) => {
  if (userIds.length === 0) return;
  const { title, push, email } = approval(env);
  const { results } = await env.DB.prepare(
    `SELECT ${PROVEN_EMAIL} FROM "user" WHERE "id" IN (SELECT value FROM json_each(?))`,
  )
    .bind(JSON.stringify(userIds))
    .all<{ email: string | null }>();
  const addresses = results.flatMap(({ email: to }) => (to ? [to] : []));
  const left = addresses.length - APPROVAL_EMAILS_AT_ONCE;
  if (left > 0)
    console.warn(`${String(left)} people let in were told by push only`);

  // One failing must not stop the other.
  const outcomes = await Promise.allSettled([
    queueForUsers(env, userIds, { title, body: push }),
    emailEach(env, addresses.slice(0, APPROVAL_EMAILS_AT_ONCE), {
      title,
      body: email,
    }),
  ]);
  outcomes.forEach((outcome) => {
    if (outcome.status === 'rejected')
      console.error('An approval notice failed', emailProblem(outcome.reason));
  });
};
