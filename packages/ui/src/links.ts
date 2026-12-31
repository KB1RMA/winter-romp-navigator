/** Where the header and footer lead, which depends on the host that shows them. */
export type Links = {
  /** The website, for other hosts. Left out on the website itself. */
  site?: string;
  /** The account page is on the API, so other hosts give its full address. */
  account: string;
  /** The map in a browser, where it is open to people who are let in. */
  map?: string | undefined;
  /** The commit this Worker was deployed from, where the deploy said. */
  commit?: string | undefined;
};
