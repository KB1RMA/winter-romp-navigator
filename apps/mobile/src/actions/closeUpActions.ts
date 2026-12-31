import { ApiError, needsAccountCheck } from '@/services/api';
import { downloadCloseUp } from '@/services/mapApi';
import { getAccountState } from '@/storage/accountState';
import {
  getCloseUpState,
  removeCloseUp,
  saveCloseUp,
  setCloseUpStatus,
} from '@/storage/closeUpStore';
import { accountActions } from './accountActions';

const getNewest = async () => {
  try {
    const found = await downloadCloseUp(getCloseUpState().saved?.etag ?? null);
    if (found) saveCloseUp(found.text, found.etag);
  } catch (error) {
    // Never published, or taken back, which takes it off this device too.
    if (error instanceof ApiError && error.status === 404) removeCloseUp();
    else throw error;
  }
};

/** Gets the drone close-up, or a newer one, if this person may have it. If that fails, the one on the device stays. */
export const syncCloseUp = async () => {
  const { token, account } = getAccountState();
  if (getCloseUpState().syncing || !token || !account?.access.allowed) return;
  setCloseUpStatus({ syncing: true });

  try {
    await getNewest();
    setCloseUpStatus({ syncing: false, problem: null });
  } catch (error) {
    console.warn('The close-up did not arrive', error);
    // The sign-in or approval ended. Asking about the account notices.
    if (needsAccountCheck(error)) accountActions.refresh().catch(console.log);
    setCloseUpStatus({
      syncing: false,
      problem:
        error instanceof Error
          ? error.message
          : 'The drone close-up could not be downloaded',
    });
  }
};
