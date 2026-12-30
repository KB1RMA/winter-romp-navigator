import { useEffect, useSyncExternalStore } from 'react';
import { accountActions } from '@/actions/accountActions';
import { isLocked } from '@/model/access';
import { getAccountState, subscribeToAccount } from '@/storage/accountState';
import { useAppState } from './useAppState';
import { useForeground } from './useForeground';
import { useHasMap } from './useHasMap';

/** The account as this phone last saw it. `ended` means they should sign in again. */
export const useAccount = () => {
  const saved = useSyncExternalStore(subscribeToAccount, getAccountState);

  return {
    account: saved.account,
    signedIn: saved.token !== null,
    /** Signed in, and let in. Groups, news and sending reports need this. */
    allowed: saved.token !== null && saved.account?.access.allowed === true,
    ended: saved.account !== null && saved.token === null,
  };
};

/** Whether their role lets them see accounts and answer requests to join. */
export const useManagesPeople = () => {
  const { account, ended } = useAccount();

  return !ended && (account?.permissions?.includes('people') ?? false);
};

/** Whether to ask for a sign-in instead of showing the app. */
export const useLocked = () => {
  const saved = useSyncExternalStore(subscribeToAccount, getAccountState);
  const { session, recordingId } = useAppState();
  const hasMap = useHasMap();

  return isLocked(saved, {
    inGroup: session !== null,
    recording: recordingId !== null,
    hasMap,
  });
};

/** Checks the account whenever the app is opened. */
export const useAccountSync = () => {
  const foreground = useForeground();
  useEffect(() => {
    // Most likely no signal. The saved answer still counts.
    if (foreground) accountActions.refresh().catch(console.log);
  }, [foreground]);
};

/**
 * Checks the account when the caller first shows. The approval email's link can open the app
 * while it is already in front, where `useAccountSync` sees no change.
 */
export const useFreshAccount = () => {
  useEffect(() => {
    accountActions.refresh().catch(console.log);
  }, []);
};
