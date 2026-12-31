export type Commit = {
  hash: string;
  /** Whether the files differed from the commit, as they can on someone's own computer. */
  changed: boolean;
};

const REPOSITORY = 'https://github.com/KB1RMA/winter-romp-navigator';

/** Which build this is, to put in a report of a problem. `number` is what the stores count. */
export const versionLabel = (version: string | null, number?: string | null) =>
  `Version ${version ?? 'unknown'}${number ? ` (${number})` : ''}`;

export const commitLabel = (commit: Commit | null) =>
  commit
    ? `Commit ${commit.hash.slice(0, 7)}${commit.changed ? ', with changes' : ''}`
    : 'Commit unknown';

/** Where to read the code a build came from. */
export const commitUrl = ({ hash }: Commit) => `${REPOSITORY}/commit/${hash}`;
