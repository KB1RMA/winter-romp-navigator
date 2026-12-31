/** The Worker takes these as text, to put in its pages: see `rules` in wrangler.jsonc. */
declare module '*.css' {
  const styles: string;
  export default styles;
}
