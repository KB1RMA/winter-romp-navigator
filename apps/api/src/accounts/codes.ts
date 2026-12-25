import { hashToken } from '../security';
import { codeEmail, createAuth } from './auth';
import { emailProblem, emailSender } from './email';
import { fail } from './fail';

export const HOUR_MS = 60 * 60_000;
const MAX_CODES_PER_HOUR = 5;

/** False when this address has had too many, whoever asked for them. */
const countCode = async (db: D1Database, email: string) => {
  const now = Date.now();
  // Counting and saving in one statement, so requests at the same moment cannot pass the limit.
  const { meta } = await db
    .prepare(
      `INSERT INTO sent_codes (address_hash, sent_at)
       SELECT ?1, ?2 WHERE
         (SELECT COUNT(*) FROM sent_codes WHERE address_hash = ?1 AND sent_at > ?3) < ?4`,
    )
    .bind(await hashToken(email), now, now - HOUR_MS, MAX_CODES_PER_HOUR)
    .run();

  return meta.changes > 0;
};

/** Goes before anything that sends an email. */
export const requireCodeAllowance = async (env: Env, email: string) => {
  if (!emailSender(env)) throw fail(503, 'Signing in is not set up yet');
  if (!(await countCode(env.DB, email)))
    throw fail(429, 'Too many codes, try again in an hour');
};

export const isReviewAddress = ({ REVIEW_EMAIL }: Env, email: string) =>
  email === REVIEW_EMAIL?.trim().toLowerCase();

/** The code the stores' reviewers type, or null for everyone else. */
const reviewCode = async (env: Env, email: string) => {
  if (!isReviewAddress(env, email) || !/^\d{6}$/.test(env.REVIEW_CODE ?? ''))
    return null;
  const administrator = await env.DB.prepare(
    'SELECT 1 FROM administrators WHERE email = ?',
  )
    .bind(email)
    .first();

  return administrator ? null : env.REVIEW_CODE;
};

/** Emails a code to sign in with. The library makes it, keeps it and checks it. */
export const sendSignInCode = async (
  env: Env,
  origin: string,
  email: string,
) => {
  const send = emailSender(env);
  await requireCodeAllowance(env, email);
  const fixedCode = (await reviewCode(env, email)) ?? undefined;
  const code = await createAuth(env, origin, {
    withProviders: false,
    fixedCode,
  }).api.createVerificationOTP({ body: { email, type: 'sign-in' } });
  if (fixedCode || !send) return;

  await send({ to: email, ...codeEmail(code) }).catch((error: unknown) => {
    console.error('Sign-in email was not sent', emailProblem(error));
    throw fail(503, 'Could not send the email, try again');
  });
};
