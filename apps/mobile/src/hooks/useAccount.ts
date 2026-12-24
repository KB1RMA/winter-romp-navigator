import { useEffect, useSyncExternalStore } from 'react';
import { accountActions } from '@/actions/accountActions';
import { SIGN_IN_ENABLED } from '@/model/features';
import { accessOf, isLocked } from '@/model/access';
import { getAccountState, subscribeToAccount } from '@/storage/accountState';
import { useAppState } from './useAppState';
import { useForeground } from './useForeground';

/** The account as this phone last saw it. `ended` means they should sign in again. */
export const useAccount = () => {
  const saved = useSyncExternalStore(subscribeToAccount, getAccountState);

  return {
    account: saved.account,
    ended: saved.account !== null && saved.token === null,
    open: accessOf(saved)?.mode !== 'registered',
  };
};

/** Whether to ask for a sign-in instead of showing the app. */
export const useLocked = () => {
  const saved = useSyncExternalStore(subscribeToAccount, getAccountState);
  const { session, recordingId } = useAppState();

  // Without a way to sign in, locking would leave no way back.
  return (
    SIGN_IN_ENABLED &&
    isLocked(saved, {
      inGroup: session !== null,
      recording: recordingId !== null,
    })
  );
};

/** Checks the account whenever the app is opened. */
export const useAccountSync = () => {
  const foreground = useForeground();
  useEffect(() => {
    // Most likely no signal. The saved answer still counts.
    if (foreground) accountActions.refresh().catch(console.log);
  }, [foreground]);
};
