import { signedOut, withAnonymousAccess } from '@/model/access';
import { accountApi } from '@/services/accountApi';
import { ApiError } from '@/services/api';
import { refreshPushToken } from '@/services/push';
import {
  accountReady,
  getAccountState,
  setAccountState,
} from '@/storage/accountState';

const hasEnded = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

/** Runs a request as the signed-in person. If the sign-in has ended, keeps their account but forgets the token. */
const signedIn = async <T>(run: (token: string) => Promise<T>): Promise<T> => {
  const { token } = getAccountState();
  if (!token) throw new Error('Sign in first');

  try {
    return await run(token);
  } catch (error) {
    if (!hasEnded(error)) throw error;
    if (getAccountState().token === token)
      await setAccountState({ token: null });
    throw new Error('Your sign-in has ended. Sign in again.', { cause: error });
  }
};

/** Everything someone can do with their account. None of it is needed to use the app while access is open. */
export const accountActions = {
  startSignIn: (email: string) => accountApi.startSignIn(email),
  finishSignIn: async (requestId: string, code: string) => {
    const { token, account } = await accountApi.finishSignIn(requestId, code);
    await setAccountState({ token, account, access: null });
    // Ties this phone to the account, so an administrator hears about requests.
    refreshPushToken().catch(console.warn);
  },
  /** Asks the server again. With no signal it fails, and everything stays as it was. */
  refresh: async () => {
    await accountReady;
    const { token } = getAccountState();

    if (token) {
      const account = await signedIn(accountApi.account);
      // They may have signed out while this was on its way.
      if (getAccountState().token === token) await setAccountState({ account });

      return;
    }

    const access = await accountApi.access();
    if (!getAccountState().token)
      await setAccountState(withAnonymousAccess(getAccountState(), access));
  },
  askForAccess: async (name: string, message: string) => {
    const account = await signedIn((token) =>
      accountApi.askForAccess(token, { name, message }),
    );
    await setAccountState({ account });
  },
  signOut: async () => {
    const { token } = getAccountState();
    if (token)
      await accountApi.signOut(token).catch((error: unknown) => {
        // Already signed out as far as the server is concerned.
        if (!hasEnded(error)) throw error;
      });
    await setAccountState({ token: null, ...signedOut(getAccountState()) });
  },
  deleteAccount: async () => {
    await signedIn(accountApi.deleteAccount);
    await setAccountState({ token: null, ...signedOut(getAccountState()) });
  },

  // Administrators
  accessRequests: () => signedIn(accountApi.accessRequests),
  registrations: () => signedIn(accountApi.registrations),
  approve: (userId: string, registrationId?: number) =>
    signedIn((token) => accountApi.approve(token, userId, registrationId)),
  decline: (userId: string) =>
    signedIn((token) => accountApi.decline(token, userId)),
};
