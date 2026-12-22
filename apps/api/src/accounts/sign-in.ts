import type { SignInStarted } from '@romp/shared';
import { hashToken, randomToken, secretsMatch } from '../security';
import type { SendEmailTo } from './email';

const HOUR_MS = 60 * 60_000;
const CODE_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

const randomDigits = () =>
  String(
    new DataView(crypto.getRandomValues(new Uint8Array(4)).buffer).getUint32(
      0,
    ) % 1_000_000,
  ).padStart(6, '0');

/** Six digits alone are quick to guess from a hash, so the request id, which is never stored, goes in too. */
const hashCode = (requestId: string, code: string) =>
  hashToken(`${requestId}:${code}`);

const forget = (db: D1Database, requestHash: string) =>
  db
    .prepare(
      'DELETE FROM sign_in_codes WHERE request_hash = ? RETURNING request_hash',
    )
    .bind(requestHash)
    .first();

/** Emails a code. Null when this address has had too many. */
export const startSignIn = async (
  db: D1Database,
  send: SendEmailTo,
  email: string,
): Promise<SignInStarted | null> => {
  const requestId = randomToken();
  const requestHash = await hashToken(requestId);
  const code = randomDigits();
  const now = Date.now();
  // Counting and saving in one statement, so requests at the same moment cannot pass the limit.
  const { meta } = await db
    .prepare(
      `INSERT INTO sign_in_codes (request_hash, code_hash, email, created_at)
       SELECT ?1, ?2, ?3, ?4 WHERE
         (SELECT COUNT(*) FROM sign_in_codes WHERE email = ?3 AND created_at > ?5) < ?6`,
    )
    .bind(
      requestHash,
      await hashCode(requestId, code),
      email,
      now,
      now - HOUR_MS,
      MAX_CODES_PER_HOUR,
    )
    .run();
  if (meta.changes === 0) return null;

  try {
    await send({
      to: email,
      subject: `${code} is your No Whining code`,
      text: `Your code is ${code}. It works once, for the next 10 minutes.\n\nIf you did not ask for it, you can ignore this email.`,
    });
  } catch (error) {
    await forget(db, requestHash);
    throw error;
  }

  return { requestId, expiresAt: now + CODE_MS };
};

/** The address the code proves, or null if the code is wrong, used or too old. */
export const finishSignIn = async (
  db: D1Database,
  requestId: string,
  code: string,
): Promise<string | null> => {
  const requestHash = await hashToken(requestId);
  // Counts the guess before checking it, so guesses sent together cannot pass the limit.
  const row = await db
    .prepare(
      `UPDATE sign_in_codes SET attempts = attempts + 1
       WHERE request_hash = ? AND attempts < ? AND created_at > ?
       RETURNING email, code_hash AS codeHash`,
    )
    .bind(requestHash, MAX_ATTEMPTS, Date.now() - CODE_MS)
    .first<{ email: string; codeHash: string }>();
  if (!row) return null;
  if (!(await secretsMatch(await hashCode(requestId, code), row.codeHash)))
    return null;

  // Only one of two requests with the right code gets to delete it.
  return (await forget(db, requestHash)) ? row.email : null;
};
