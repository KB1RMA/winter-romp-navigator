import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { SavedAccount } from '@/model/access';

/** An account with no token means the sign-in ended and they should sign in again. */
export type AccountState = SavedAccount & { token: string | null };

const TOKEN_KEY = 'account-token';
const KEY = 'romp-account-2';
/** iOS can start the app in the background for a location while the phone is locked. */
const TOKEN_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let state: AccountState = { token: null, account: null, access: null };
const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

/** Not the same as having none: it is still there, and can be read later. */
let unread = false;

/** Without its token, a saved account counts as one whose sign-in ended, and keeps its access. */
const loadToken = () =>
  SecureStore.getItemAsync(TOKEN_KEY, TOKEN_OPTIONS)
    .then((token) => {
      unread = false;

      return token;
    })
    .catch((error: unknown) => {
      unread = true;
      console.warn('Could not load the sign-in', error);

      return null;
    });

/** Resolves once loaded, or if that fails: nothing in the app may wait on an account. */
export const accountReady: Promise<void> = Promise.all([
  loadToken(),
  AsyncStorage.getItem(KEY),
])
  .then(([token, saved]) => {
    state = {
      ...state,
      ...(saved ? (JSON.parse(saved) as Partial<SavedAccount>) : {}),
      token,
    };
    notify();
  })
  .catch((error: unknown) => {
    console.warn('Could not load the account', error);
  });

export const getAccountState = () => state;

/** Tries again if the token could not be read at launch. */
export const reloadToken = async () => {
  await accountReady;
  if (!unread) return;
  const token = await loadToken();
  // They may have signed in meanwhile.
  if (!token || state.token) return;
  state = { ...state, token };
  notify();
};

const saveToken = async (token: string | null) => {
  await (token
    ? SecureStore.setItemAsync(TOKEN_KEY, token, TOKEN_OPTIONS)
    : SecureStore.deleteItemAsync(TOKEN_KEY));
  unread = false;
};

export const setAccountState = async (changes: Partial<AccountState>) => {
  state = { ...state, ...changes };
  notify();
  const { account, access } = state;
  await Promise.all([
    // Only when it changes, so that one that could not be read is never deleted.
    ...(changes.token === undefined ? [] : [saveToken(changes.token)]),
    AsyncStorage.setItem(KEY, JSON.stringify({ account, access })),
  ]);
};

export const subscribeToAccount = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};
