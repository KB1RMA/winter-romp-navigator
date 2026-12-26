// Optional, so the API runs with whatever is set up. See docs/accounts.md.
type AccountSettings = {
  /** Set this to send with Resend, or bind EMAIL to send with Cloudflare Email Service. */
  RESEND_API_KEY?: string;
  EMAIL?: SendEmail;
  /** The address codes come from, on a domain set up with that service. */
  EMAIL_FROM?: string;
  /** "true" prints emails, codes included, instead of sending them. Only `npm run dev` sets it. */
  LOG_EMAILS?: string;

  // Each way to sign in appears once all of its settings are there.
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FACEBOOK_APP_ID?: string;
  FACEBOOK_APP_SECRET?: string;
  /**
   * SHA-256 fingerprints of the certificates the Android app is signed with, separated by commas.
   * Turns on passkeys there. On iOS, APPLE_TEAM_ID alone does.
   */
  ANDROID_CERT_SHA256?: string;
  /** The Services ID, not the app's bundle identifier: everyone signs in through Apple's website. */
  APPLE_SERVICE_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  /** Contents of the .p8 key for Sign in with Apple. Not the one for push. */
  APPLE_KEY?: string;

  /**
   * One address that signs in with a code that stays the same and is never emailed, because the
   * stores' reviewers cannot read our email. Never works for an administrator.
   */
  REVIEW_EMAIL?: string;
  REVIEW_CODE?: string;

  /** Addresses that may moderate, with commas between them. A secret: this repository is public. */
  ADMIN_EMAILS?: string;
};
// Both names exist: the global one types handlers, the other types `cloudflare:workers`.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
interface Env extends AccountSettings {}
declare namespace Cloudflare {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
  interface Env extends AccountSettings {}
}
