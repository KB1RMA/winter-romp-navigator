import {
  type Account,
  type AskForAccess,
  describeVehicle,
  type NotificationChanges,
  type Provider,
  type Vehicle,
} from '@romp/shared';
import { signedOut, withAnonymousAccess } from '@/model/access';
import { accountApi } from '@/services/accountApi';
import { ApiError, api } from '@/services/api';
import { authClient } from '@/services/authClient';
import { clearOldPosition, forgetGroup } from '@/services/location';
import { refreshPushToken } from '@/services/push';
import { takeBackReports } from '@/services/reportSync';
import {
  getAccountState,
  reloadToken,
  setAccountState,
} from '@/storage/accountState';
import { getState, ready, setState } from '@/storage/appState';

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

/**
 * Puts the account's vehicle where groups read it. A group they are already in is told by
 * LiveProvider, which keeps trying until it shows.
 */
const adoptVehicle = async ({ vehicle }: Account) => {
  // An older server keeps no vehicle, so what was typed stays.
  if (vehicle === undefined) return;
  // Saving before the state has loaded would replace what is saved.
  await ready;
  // With none, whatever is left here may be someone else's.
  const truck = vehicle ? describeVehicle(vehicle) : '';
  const { profile } = getState();
  if (profile.truck !== truck)
    await setState({ profile: { ...profile, truck } });
};

/** For signing out: a vehicle from this account must not pass to whoever is next. */
const leaveVehicle = async () => {
  const { account } = getAccountState();
  const { profile } = getState();
  await setState({
    vehicleAsked: false,
    ...(account?.vehicle === undefined
      ? {}
      : { profile: { ...profile, truck: '' } }),
  });
};

/** Asks the server again. With no signal it fails, and everything stays as it was. */
const refresh = async () => {
  await reloadToken();
  const { token } = getAccountState();

  if (token) {
    const account = await signedIn(accountApi.account);

    // They may have signed out while this was on its way.
    if (getAccountState().token === token) {
      await setAccountState({ account });
      await adoptVehicle(account);
    }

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

/** As long as a name can be in a group. */
const GROUP_NAME_MAX = 40;

/** What it says once a group or request is gone. */
const GONE = [401, 403, 404, 409];

/** Carries on if there is nothing left to leave, but not if the server was busy or out of reach. */
const unlessGone = (error: unknown) => {
  if (!(error instanceof ApiError) || !GONE.includes(error.status)) throw error;
  console.warn(error);
};

/** What this device posted is not tied to the account on the server, so it goes first. */
const removeTraces = async () => {
  const { session, joinRequest } = getState();

  if (session) {
    await api.leaveGroup(session).catch(unlessGone);
    await forgetGroup({ removed: true });
  }

  // One may be left in an earlier group, from when there was no signal.
  await clearOldPosition();

  // Otherwise a member could still let them in, name and truck included.
  if (joinRequest?.status === 'pending') {
    await api.cancelRequest(joinRequest).catch(unlessGone);
    await setState({ joinRequest: null });
  }

  await takeBackReports();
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

  /** Returns whether they signed in. They may have changed their mind. */
  signInWithPasskey: async () => {
    const token = await authClient.signInWithPasskey();
    if (token) await enter(token);

    return token !== null;
  },
  addPasskey: async () => {
    if (await signedIn(authClient.addPasskey)) await refresh();
  },
  removePasskey: async (id: string) => {
    await signedIn((token) => accountApi.removePasskey(token, id)).catch(
      (error: unknown) => {
        // Already removed, on another device. The list is out of date.
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
      },
    );
    await refresh();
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
  saveVehicle: async (vehicle: Vehicle) => {
    const account = await signedIn((token) =>
      accountApi.saveVehicle(token, vehicle),
    );
    await setAccountState({ account });
    await adoptVehicle(account);
  },
  saveNotifications: async (changes: NotificationChanges) => {
    const account = await signedIn((token) =>
      accountApi.saveNotifications(token, changes),
    );
    await setAccountState({ account });
  },
  askForAccess: async (request: AskForAccess) => {
    const account = await signedIn((token) =>
      accountApi.askForAccess(token, request),
    );
    await setAccountState({ account });
    await adoptVehicle(account);
    // Their group will want a name too, and this is one less thing to type.
    const { profile } = getState();
    if (!profile.name.trim())
      await setState({
        profile: { ...profile, name: request.name.slice(0, GROUP_NAME_MAX) },
      });
  },
  signOut: async () => {
    const { token } = getAccountState();
    if (token)
      await accountApi.signOut(token).catch((error: unknown) => {
        // Already signed out as far as the server is concerned.
        if (!hasEnded(error)) throw error;
      });
    await leaveVehicle();
    await setAccountState({ token: null, ...signedOut(getAccountState()) });
  },
  /** Leaves the group and takes back this device's reports as well. */
  deleteAccount: async () => {
    // First, so that nothing is taken back if the sign-in has ended.
    await refresh();
    await removeTraces();
    await signedIn(accountApi.deleteAccount);
    await leaveVehicle();
    await setAccountState({ token: null, ...signedOut(getAccountState()) });
  },

  // Administrators
  accessRequests: () => signedIn(accountApi.accessRequests),
  users: () => signedIn(accountApi.users),
  roles: () => signedIn(accountApi.roles),
  giveRole: async (email: string, role: string) => {
    await signedIn((token) => accountApi.giveRole(token, { email, role }));
    // It may have been their own.
    await refresh();
  },
  removeRole: async (id: number) => {
    await signedIn((token) => accountApi.removeRole(token, id));
    await refresh();
  },
  registrations: () => signedIn(accountApi.registrations),
  approve: (userId: string, registrationId?: number) =>
    signedIn((token) => accountApi.approve(token, userId, registrationId)),
  decline: (userId: string) =>
    signedIn((token) => accountApi.decline(token, userId)),
};
