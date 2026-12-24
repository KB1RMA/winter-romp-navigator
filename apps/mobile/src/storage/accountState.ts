import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { SavedAccount } from '@/model/access';

/** An account with no token means the sign-in ended and they should sign in again. */
export type AccountState = SavedAccount & { token: string | null };

const TOKEN_KEY = 'account-token';
const KEY = 'romp-account-2';

let state: AccountState = { token: null, account: null, access: null };
const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

/** Without its token, a saved account counts as one whose sign-in ended, and keeps its access. */
const loadToken = () =>
  SecureStore.getItemAsync(TOKEN_KEY).catch((error: unknown) => {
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

export const setAccountState = async (changes: Partial<AccountState>) => {
  state = { ...state, ...changes };
  notify();
  const { token, account, access } = state;
  await Promise.all([
    token
      ? SecureStore.setItemAsync(TOKEN_KEY, token)
      : SecureStore.deleteItemAsync(TOKEN_KEY),
    AsyncStorage.setItem(KEY, JSON.stringify({ account, access })),
  ]);
};

export const subscribeToAccount = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};
