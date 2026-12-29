/** What administrators are told. None of it says who it is about. */
import { queueForAdministrators } from '../push';
import { emailProblem, emailSender } from './email';
import { emailsWith } from './roles';

type Notice = { title: string; body: string };

/** Sign-in codes share the email service's daily limit, so sign-ups get only this much of it. */
export const SIGN_UP_EMAILS_PER_DAY = 20;
const DAY_MS = 24 * 60 * 60_000;

const JOIN_REQUEST: Notice = {
  title: 'Someone asked to join',
  body: 'Open the app to answer.',
};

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
    console.warn('Email is not set up, so administrators were not told', title);

    return;
  }

  const sent = await Promise.allSettled(
    to.map((email) => send({ to: email, subject: title, text: body })),
  );
  const problems = sent.flatMap((result) =>
    result.status === 'rejected' ? [emailProblem(result.reason)] : [],
  );
  if (problems.length > 0)
    console.error('Administrators were not emailed', problems);
};

/** By push, or by email if no administrator who wants it has a phone set up. */
export const notifyOfJoinRequest = async (env: Env) => {
  if ((await queueForAdministrators(env, JOIN_REQUEST)) > 0) return;
  await emailEach(env, await wanting(env, 'join_requests'), JOIN_REQUEST);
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
