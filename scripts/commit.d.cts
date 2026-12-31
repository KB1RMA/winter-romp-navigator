export type Commit = {
  hash: string;
  /** Whether the files differed from the commit, or null where nothing can tell. */
  changed: boolean | null;
};
export const readCommit: (
  env?: Record<string, string | undefined>,
) => Commit | null;
