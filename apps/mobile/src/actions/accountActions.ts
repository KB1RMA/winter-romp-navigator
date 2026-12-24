import type { Provider } from '@romp/shared';
import { signedOut, withAnonymousAccess } from '@/model/access';
import { removeReport } from '@/model/reports';
import { accountApi } from '@/services/accountApi';
import { ApiError, api } from '@/services/api';
import { authClient } from '@/services/authClient';
import { forgetGroup } from '@/services/location';
import { refreshPushToken } from '@/services/push';
import { syncReports } from '@/services/reportSync';
import {
  accountReady,
  getAccountState,
  setAccountState,
} from '@/storage/accountState';
import { getState } from '@/storage/appState';
import { changeReports, getReportState } from '@/storage/reportStore';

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

/** Asks the server again. With no signal it fails, and everything stays as it was. */
const refresh = async () => {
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
};

/** Keeps the session before asking about the account, which a weak signal may not manage. */
const enter = async (token: string) => {
  await setAccountState({ token, account: null, access: null });
  // Ties this phone to the account, so an administrator hears about requests.
  refreshPushToken().catch(console.warn);
  await refresh();
};

/** Carries on if the server refuses, but not if it could not be reached. */
const unlessRefused = (error: unknown) => {
  if (!(error instanceof ApiError) || error.status === 0) throw error;
  console.warn(error);
};

/** What this device posted is not tied to the account on the server, so it goes first. */
const removeTraces = async () => {
  const { session } = getState();

  if (session) {
    await api.leaveGroup(session).catch(unlessRefused);
    await forgetGroup();
  }

  const { own } = getReportState();
  if (own.length === 0) return;
  await changeReports((state) =>
    own.reduce((before, { id }) => removeReport(before, id), state),
  );
  await syncReports().catch(unlessRefused);
};

/** Everything someone can do with their account. */
export const accountActions = {
  signInOptions: accountApi.signInOptions,
  sendCode: authClient.sendCode,
  finishWithCode: async (email: string, code: string) => {
    const token = await authClient.finishWithCode(email, code);
    if (!token) throw new Error('Something went wrong. Try again.');
    await enter(token);
  },
  /** Returns whether they signed in. They may have changed their mind. */
  signInWith: async (provider: Provider) => {
    const token = await authClient.signInWith(provider);
    if (token) await enter(token);

    return token !== null;
  },

  connect: async (provider: Provider) => {
    await signedIn((token) => authClient.connect(token, provider));
    await refresh();
  },
  disconnect: async (connectionId: string) => {
    await signedIn((token) => accountApi.disconnect(token, connectionId));
    await refresh();
  },
  sendChangeCode: (email: string) =>
    signedIn((token) => authClient.sendChangeCode(token, email)),
  changeEmail: async (email: string, code: string) => {
    await signedIn((token) => authClient.changeEmail(token, email, code));
    await refresh();
  },

  refresh,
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
  /** Leaves the group and takes back this device's reports as well. */
  deleteAccount: async () => {
    // First, so that nothing is taken back if the sign-in has ended.
    await refresh();
    await removeTraces();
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
