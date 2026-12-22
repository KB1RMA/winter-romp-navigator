// Optional, so the API runs without push. `wrangler types` only knows required secrets.
type PushSecrets = {
  /** Contents of the .p8 key from the Apple Developer site. */
  APNS_KEY?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  /** The Firebase service account's JSON key file. */
  FCM_SERVICE_ACCOUNT?: string;
};
// Both names exist: the global one types handlers, the other types `cloudflare:workers`.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
interface Env extends PushSecrets {}
declare namespace Cloudflare {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
  interface Env extends PushSecrets {}
}
