import type { Access, Account } from '@romp/shared';

/**
 * What this phone last heard about access. An account outlives its session, so someone
 * whose sign-in ended keeps what they had.
 */
export type SavedAccount = { account: Account | null; access: Access | null };

export const accessOf = ({ account, access }: SavedAccount) =>
  account?.access ?? access;

/** Locked only on a clear no from the server, and never on someone who is out there with others. */
export const isLocked = (
  saved: SavedAccount,
  { inGroup, recording }: { inGroup: boolean; recording: boolean },
) => accessOf(saved)?.allowed === false && !inGroup && !recording;

/** The top-level routes that stay open. None shows the map. */
const OPEN_WHEN_LOCKED: readonly string[] = ['account', 'join/[code]', 'scan'];

/** Any other route is hidden while locked, so a new one is covered from the start. */
export const isHidden = (route: string, locked: boolean) =>
  locked && !OPEN_WHEN_LOCKED.includes(route);

/** Adds an answer given without a session. It says nothing about an account, so it cannot lock one. */
export const withAnonymousAccess = (
  saved: SavedAccount,
  access: Access,
): SavedAccount => (saved.account ? saved : { account: null, access });

/** What is left after signing out, without having to ask the server. */
export const signedOut = (saved: SavedAccount): SavedAccount => ({
  account: null,
  access: accessOf(saved) ? { allowed: false } : null,
});

/** The top-level routes that are nothing without the trail map. */
const NEEDS_MAP: readonly string[] = ['drive', 'relief', 'trail/[id]'];

export const needsMap = (route: string, hasMap: boolean) =>
  !hasMap && NEEDS_MAP.includes(route);
