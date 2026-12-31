/** The bindings in wrangler.jsonc, for `cloudflare:workers`. */
declare namespace Cloudflare {
  interface Env {
    ASSETS: Fetcher;
    /** Where the account page is. */
    API_URL: string;
    /** Where the map in a browser is. */
    MAP_URL: string;
    /** Given by the deploy command, to say which build is running. */
    COMMIT?: string;
    /**
     * Optional, so the pages work before an address is set. Kept out of the repository:
     * `wrangler secret put SUPPORT_EMAIL`, or .dev.vars locally.
     */
    SUPPORT_EMAIL?: string;
  }
}
