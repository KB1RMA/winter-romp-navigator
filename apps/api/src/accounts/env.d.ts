// Optional, so the API runs without email. See docs/accounts.md > Sending email.
type EmailSettings = {
  /** Set this to send with Resend, or bind EMAIL to send with Cloudflare Email Service. */
  RESEND_API_KEY?: string;
  EMAIL?: SendEmail;
  /** The address codes come from, on a domain set up with that service. */
  EMAIL_FROM?: string;
  /** "true" prints emails, codes included, instead of sending them. Only `npm run dev` sets it. */
  LOG_EMAILS?: string;
};
// Both names exist: the global one types handlers, the other types `cloudflare:workers`.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
interface Env extends EmailSettings {}
declare namespace Cloudflare {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
  interface Env extends EmailSettings {}
}
