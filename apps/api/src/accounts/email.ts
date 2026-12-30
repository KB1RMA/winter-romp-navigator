export type Email = {
  to: string;
  subject: string;
  text: string;
  /** The same words with a layout. Without it, the email is plain text. */
  html?: string;
};
export type SendEmailTo = (email: Email) => Promise<void>;

const NAME = 'No Whining';
const TIMEOUT_MS = 10_000;

/** Holds a code to log. Services' own messages can repeat the address, which stays out of logs. */
class EmailError extends Error {
  readonly code: string;
  constructor(code: string) {
    super('Email was not sent');
    this.code = code;
  }
}

const withResend =
  (key: string, from: string): SendEmailTo =>
  async (email) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ from: `${NAME} <${from}>`, ...email }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Always read the body: an unread one holds its connection open.
    await response.text();
    if (!response.ok) throw new EmailError(`Resend ${response.status}`);
  };

const withCloudflare =
  (binding: SendEmail, from: string): SendEmailTo =>
  async (email) => {
    await binding.send({ ...email, from: { email: from, name: NAME } });
  };

const toLog: SendEmailTo = ({ to, subject, text }) => {
  console.log(`Email to ${to}: ${subject}\n${text}`);

  return Promise.resolve();
};

/** Every email leaves through here. Null when no service is set up. */
export const emailSender = ({
  RESEND_API_KEY,
  EMAIL,
  EMAIL_FROM,
  LOG_EMAILS,
}: Env): SendEmailTo | null => {
  if (RESEND_API_KEY && EMAIL_FROM)
    return withResend(RESEND_API_KEY, EMAIL_FROM);
  if (EMAIL && EMAIL_FROM) return withCloudflare(EMAIL, EMAIL_FROM);

  return LOG_EMAILS === 'true' ? toLog : null;
};

export const emailProblem = (error: unknown) =>
  error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
