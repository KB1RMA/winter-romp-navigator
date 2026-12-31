export type Commit = {
  hash: string;
  /** Whether the files differed from the commit. */
  changed: boolean;
};
export const readCommit: (
  env?: Record<string, string | undefined>,
) => Commit | null;
