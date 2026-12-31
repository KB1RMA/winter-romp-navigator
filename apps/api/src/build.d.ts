// Not in wrangler.jsonc: each deploy command gives it, and local runs have none.
type BuildVars = {
  /** The commit the Worker was deployed from. */
  COMMIT?: string;
};
// Both names exist: the global one types handlers, the other types `cloudflare:workers`.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
interface Env extends BuildVars {}
declare namespace Cloudflare {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merging needs an interface
  interface Env extends BuildVars {}
}
